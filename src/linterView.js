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

function registerLinters(context) {
    const display = createDisplay(context);
    const pending = new Map(TOOLS.map((tool) => [tool, new Map()])); // tool -> document -> its last check, with the errors it holds back
    const autoSaved = new WeakSet(); // documents whose last save came from the auto save delay
    const warned = new Set();

    const cancel = (tool, document) => {
        const last = pending.get(tool).get(document);
        clearTimeout(last?.timer);
        last?.controller.abort();
        pending.get(tool).delete(document);
    };

    const warnOnce = async (tool, message) => {
        if (warned.has(message)) return;
        warned.add(message);
        const [guide, settings] = ["How to Install", "Open Settings"];
        const choice = await vscode.window.showWarningMessage(message, guide, settings);
        if (choice === guide) vscode.env.openExternal(vscode.Uri.parse(tool.guide));
        if (choice === settings) vscode.commands.executeCommand("workbench.action.openSettings", getSection(tool));
    };

    /** Show the errors found while typing, except the new ones on the line with the cursor. */
    const showTyped = (tool, document, last, lines, errors) => {
        const { visible, held } = holdBack(errors, display.getShown(tool, document), getCursorRows(document), lines.length);
        display.show(tool, document, lines, visible);
        last.held = held.length ? { rows: groupByLine(held, lines.length).map(({ row }) => row), lines, errors } : undefined;
    };

    /** Show the errors held back on the lines that the cursor has left. */
    const release = () => {
        for (const [tool, documents] of pending) {
            for (const [document, last] of documents) {
                if (!last.held) continue;
                const cursors = getCursorRows(document);
                if (last.held.rows.some((row) => !cursors.includes(row))) showTyped(tool, document, last, last.held.lines, last.held.errors);
            }
        }
    };

    /** Check a document. While typing, code that cannot be parsed keeps the errors it had. */
    const update = async (tool, document, typing, signal) => {
        const { fileName: file } = document;
        const config = getConfig(tool, document);
        const configured = config.get("path").trim();
        const code = document.getText();
        const result = await check(tool, findCommands({ name: tool.name, file, top: getTop(document), configured }), file, code, {
            args: config.get("args"),
            cwd: tool.inProject ? findRoot(file, getProject(document)) : undefined,
            cache: path.join(context.globalStorageUri.fsPath, tool.name),
            signal
        });
        if (!result || signal.aborted) return;
        if (result.missing) {
            warnOnce(tool, configured ? `${tool.name} was not found at ${configured}.` : `${tool.name} was not found, so its errors are not shown.`);
        } else if (result.failure) {
            warnOnce(tool, `${tool.name} could not check the code: ${result.failure}`);
        } else if (!typing) {
            display.show(tool, document, code.split(/\r?\n/), result.errors);
        } else if (result.complete) {
            showTyped(tool, document, pending.get(tool).get(document), code.split(/\r?\n/), result.errors);
        }
    };

    const schedule = (tool, document, typing = false) => {
        cancel(tool, document);
        if (!getConfig(tool, document).get("enabled")) {
            display.show(tool, document, [], []);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => update(tool, document, typing, controller.signal), typing ? DELAY : 0);
        pending.get(tool).set(document, { timer, controller });
    };

    const scheduleNew = () => {
        for (const { document } of vscode.window.visibleTextEditors) {
            for (const tool of getTools(document)) if (!pending.get(tool).has(document)) schedule(tool, document);
        }
    };

    context.subscriptions.push(
        { dispose: () => TOOLS.forEach((tool) => [...pending.get(tool).keys()].forEach((document) => cancel(tool, document))) },
        vscode.window.onDidChangeVisibleTextEditors((editors) => {
            editors.forEach(display.draw);
            scheduleNew();
        }),
        vscode.window.onDidChangeTextEditorSelection(release),
        vscode.window.onDidChangeActiveTextEditor(release),
        vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
            if (!contentChanges.length) return;
            display.move(document, contentChanges);
            for (const tool of getTools(document)) if (getConfig(tool, document).get("run") === "onType") schedule(tool, document, true);
        }),
        vscode.workspace.onWillSaveTextDocument(({ document, reason }) => {
            if (reason === vscode.TextDocumentSaveReason.AfterDelay) autoSaved.add(document);
            else autoSaved.delete(document);
        }),
        vscode.workspace.onDidSaveTextDocument((document) => {
            // An auto save after a delay happens in the middle of a line, so it counts as typing.
            const isTyping = (tool) => autoSaved.has(document) && getConfig(tool, document).get("run") === "onType";
            for (const tool of getTools(document)) schedule(tool, document, isTyping(tool));
        }),
        vscode.workspace.onDidCloseTextDocument((document) => {
            for (const tool of getTools(document)) cancel(tool, document);
            display.forget(document);
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            const changed = TOOLS.filter((tool) => event.affectsConfiguration(getSection(tool)));
            if (!changed.length) return;
            warned.clear();
            for (const tool of changed) [...pending.get(tool).keys()].forEach((document) => schedule(tool, document));
            scheduleNew();
        })
    );
    scheduleNew();
}

module.exports = { registerLinters };
