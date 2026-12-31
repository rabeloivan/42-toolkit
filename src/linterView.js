// Decides when to check the code with each tool, and which errors wait.

const os = require("os");
const path = require("path");
const vscode = require("vscode");
const { createDisplay } = require("./errorView");
const { findCommands, findRoot, groupByLine, holdBack, check } = require("./linter");
const { TOOLS, getTools, getSection, getConfig } = require("./toolSettings");

const DELAY = 500; // after the last key

const getProject = (document) => vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? path.dirname(document.fileName);

/** Virtual environments are trusted up to the home folder, or to the open folder outside it. */
function getTop(document) {
    const home = os.homedir();
    return document.fileName.startsWith(home + path.sep) ? home : getProject(document);
}

/** Return the lines with a cursor, when the document is the one in use. */
function getCursorRows(document) {
    const editor = vscode.window.activeTextEditor;
    return editor?.document === document ? editor.selections.map(({ active }) => active.line) : [];
}

/** The checks of the open documents: each tool keeps the last one of each document. */
class Checks {
    constructor(display, cacheFolder) {
        this.display = display;
        this.cacheFolder = cacheFolder;
        this.pending = new Map(TOOLS.map((tool) => [tool, new Map()])); // tool -> document -> its last check, with the errors it holds back
        this.warned = new Set();
    }

    schedule(tool, document, typing = false) {
        this.cancel(tool, document);
        if (!getConfig(tool, document).get("enabled")) {
            this.display.show(tool, document, [], []);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => this.update(tool, document, typing, controller.signal), typing ? DELAY : 0);
        this.pending.get(tool).set(document, { timer, controller });
    }

    /** Check the documents on screen that have no check yet. */
    scheduleNew() {
        for (const { document } of vscode.window.visibleTextEditors) {
            for (const tool of getTools(document)) if (!this.pending.get(tool).has(document)) this.schedule(tool, document);
        }
    }

    /** Check again, after its settings changed, every document that a tool has checked. */
    scheduleAgain(tools) {
        this.warned.clear();
        for (const tool of tools) [...this.pending.get(tool).keys()].forEach((document) => this.schedule(tool, document));
        this.scheduleNew();
    }

    cancel(tool, document) {
        const last = this.pending.get(tool).get(document);
        clearTimeout(last?.timer);
        last?.controller.abort();
        this.pending.get(tool).delete(document);
    }

    dispose() {
        for (const [tool, documents] of this.pending) [...documents.keys()].forEach((document) => this.cancel(tool, document));
    }

    /** Check a document. While typing, code that cannot be parsed keeps the errors it had. */
    async update(tool, document, typing, signal) {
        const { fileName: file } = document;
        const config = getConfig(tool, document);
        const configured = config.get("path").trim();
        const code = document.getText();
        const result = await check(tool, findCommands({ name: tool.name, file, top: getTop(document), configured }), file, code, {
            args: config.get("args"),
            cwd: tool.inProject ? findRoot(file, getProject(document)) : undefined,
            cache: path.join(this.cacheFolder, tool.name),
            signal
        });
        if (!result || signal.aborted) return;
        if (result.missing) {
            this.warnOnce(tool, configured ? `${tool.name} was not found at ${configured}.` : `${tool.name} was not found, so its errors are not shown.`);
        } else if (result.failure) {
            this.warnOnce(tool, `${tool.name} could not check the code: ${result.failure}`);
        } else if (!typing) {
            this.display.show(tool, document, code.split(/\r?\n/), result.errors);
        } else if (result.complete) {
            this.showTyped(tool, document, code.split(/\r?\n/), result.errors);
        }
    }

    /** Show the errors found while typing, except the new ones on the line with the cursor. */
    showTyped(tool, document, lines, errors) {
        const { visible, held } = holdBack(errors, this.display.getShown(tool, document), getCursorRows(document), lines.length);
        this.display.show(tool, document, lines, visible);
        const last = this.pending.get(tool).get(document);
        last.held = held.length ? { rows: groupByLine(held, lines.length).map(({ row }) => row), lines, errors } : undefined;
    }

    /** Show the errors held back on the lines that the cursor has left. */
    release() {
        for (const [tool, documents] of this.pending) {
            for (const [document, { held }] of documents) {
                const cursors = getCursorRows(document);
                if (held?.rows.some((row) => !cursors.includes(row))) this.showTyped(tool, document, held.lines, held.errors);
            }
        }
    }

    async warnOnce(tool, message) {
        if (this.warned.has(message)) return;
        this.warned.add(message);
        const [guide, settings] = ["How to Install", "Open Settings"];
        const choice = await vscode.window.showWarningMessage(message, guide, settings);
        if (choice === guide) vscode.env.openExternal(vscode.Uri.parse(tool.guide));
        if (choice === settings) vscode.commands.executeCommand("workbench.action.openSettings", getSection(tool));
    }
}

/** Follow what the user types and saves. */
function watchDocuments(checks, display) {
    const autoSaved = new WeakSet(); // documents whose last save came from the auto save delay
    return [
        vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
            if (!contentChanges.length) return;
            display.move(document, contentChanges);
            for (const tool of getTools(document)) if (getConfig(tool, document).get("run") === "onType") checks.schedule(tool, document, true);
        }),
        vscode.workspace.onWillSaveTextDocument(({ document, reason }) => {
            if (reason === vscode.TextDocumentSaveReason.AfterDelay) autoSaved.add(document);
            else autoSaved.delete(document);
        }),
        vscode.workspace.onDidSaveTextDocument((document) => {
            // An auto save after a delay happens in the middle of a line, so it counts as typing.
            const isTyping = (tool) => autoSaved.has(document) && getConfig(tool, document).get("run") === "onType";
            for (const tool of getTools(document)) checks.schedule(tool, document, isTyping(tool));
        }),
        vscode.workspace.onDidCloseTextDocument((document) => {
            for (const tool of getTools(document)) checks.cancel(tool, document);
            display.forget(document);
        })
    ];
}

function registerLinters(context) {
    const display = createDisplay(context);
    const checks = new Checks(display, context.globalStorageUri.fsPath);
    context.subscriptions.push(
        checks,
        vscode.window.onDidChangeVisibleTextEditors((editors) => {
            editors.forEach(display.draw);
            checks.scheduleNew();
        }),
        vscode.window.onDidChangeTextEditorSelection(() => checks.release()),
        vscode.window.onDidChangeActiveTextEditor(() => checks.release()),
        ...watchDocuments(checks, display),
        vscode.workspace.onDidChangeConfiguration((event) => {
            const changed = TOOLS.filter((tool) => event.affectsConfiguration(getSection(tool)));
            if (changed.length) checks.scheduleAgain(changed);
        })
    );
    checks.scheduleNew();
}

module.exports = { registerLinters };
