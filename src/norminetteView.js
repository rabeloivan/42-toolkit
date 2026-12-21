const os = require("os");
const path = require("path");
const vscode = require("vscode");
const { findCommands, getSpan, groupByLine, moveLines, check } = require("./norminette");

const SECTION = "42-toolkit.norminette";
const DELAY = 500; // after the last key
const GUIDE = "https://github.com/42school/norminette#readme";

const isChecked = ({ uri, fileName }) => uri.scheme === "file" && /\.[ch]$/.test(fileName);
const getConfig = (document) => vscode.workspace.getConfiguration(SECTION, document.uri);

/** Virtual environments are trusted up to the home folder, or to the open folder outside it. */
function getTop(document) {
    const home = os.homedir();
    if (document.fileName.startsWith(home + path.sep)) return home;
    return vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? path.dirname(document.fileName);
}

function toDiagnostic(lines, { name, text, notice, line, column, length }) {
    const row = Math.min(line, lines.length) - 1;
    const [start, end] = getSpan(lines[row], column, length);
    const severity = notice ? vscode.DiagnosticSeverity.Information : vscode.DiagnosticSeverity.Error;
    const diagnostic = new vscode.Diagnostic(new vscode.Range(row, start, row, end), text, severity);
    diagnostic.source = "norminette";
    diagnostic.code = name;
    return diagnostic;
}

const getLine = (document, { row }) => document.lineAt(Math.min(row, document.lineCount - 1));

/** Highlight the whole line; the messages show on hover. */
function toHighlight(document, group) {
    const hoverMessage = group.errors.map(({ name, text }) =>
        new vscode.MarkdownString().appendText(`${text}  norminette(${name})`));
    return { range: getLine(document, group).range, hoverMessage };
}

/** Write `contentText` after the code of the line. */
function toText(document, group, contentText) {
    const { range: { end }, isEmptyOrWhitespace } = getLine(document, group);
    const margin = isEmptyOrWhitespace ? "0" : "0 0 0 3ch";
    return { range: new vscode.Range(end, end), renderOptions: { after: { contentText, margin } } };
}

function createLineType(color, ruler) {
    return vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        backgroundColor: new vscode.ThemeColor(color),
        overviewRulerColor: new vscode.ThemeColor(ruler),
        overviewRulerLane: vscode.OverviewRulerLane.Right
    });
}

function registerNorminette(context) {
    const errorLine = createLineType("toolkit42.norminette.errorLine", "editorOverviewRuler.errorForeground");
    const noticeLine = createLineType("toolkit42.norminette.noticeLine", "editorOverviewRuler.infoForeground");
    const messages = vscode.window.createTextEditorDecorationType({
        after: { color: new vscode.ThemeColor("editorCodeLens.foreground") },
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });
    const marked = new Map(); // document -> its lines with errors, from groupByLine
    const diagnostics = vscode.languages.createDiagnosticCollection("norminette");
    const pending = new Map(); // document -> { timer, controller } of its last check
    const warned = new Set();

    const cancel = (document) => {
        const last = pending.get(document);
        clearTimeout(last?.timer);
        last?.controller.abort();
        pending.delete(document);
    };

    const draw = (editor) => {
        const { document } = editor;
        const config = getConfig(document);
        const groups = marked.get(document) ?? [];
        const highlighted = config.get("display") === "underline" ? [] : groups;
        const pick = (notice) => highlighted.filter((group) => group.notice === notice).map((group) => toHighlight(document, group));
        editor.setDecorations(errorLine, pick(false));
        editor.setDecorations(noticeLine, pick(true));

        editor.setDecorations(messages, config.get("inlineMessages")
            ? groups.map((group) => toText(document, group, group.errors.map(({ text }) => text).join(" · ")))
            // VS Code shows no hover where a line has no text, so an empty one gets invisible text.
            : highlighted.filter((group) => getLine(document, group).isEmptyOrWhitespace)
                .map((group) => toText(document, group, "\u00a0".repeat(80))));
    };

    /** Show the errors found in `lines`, replacing the ones of the last check. */
    const show = (document, lines, errors) => {
        const underline = getConfig(document).get("display") === "underline";
        diagnostics.set(document.uri, underline ? errors.map((error) => toDiagnostic(lines, error)) : []);
        marked.set(document, groupByLine(errors, lines.length));
        for (const editor of vscode.window.visibleTextEditors) if (editor.document === document) draw(editor);
    };

    const warnOnce = async (message) => {
        if (warned.has(message)) return;
        warned.add(message);
        const [guide, settings] = ["How to Install", "Open Settings"];
        const choice = await vscode.window.showWarningMessage(message, guide, settings);
        if (choice === guide) vscode.env.openExternal(vscode.Uri.parse(GUIDE));
        if (choice === settings) vscode.commands.executeCommand("workbench.action.openSettings", SECTION);
    };

    /** Check a document. While typing, code that cannot be parsed keeps the errors it had. */
    const update = async (document, typing, signal) => {
        const configured = getConfig(document).get("path").trim();
        const code = document.getText();
        const commands = findCommands({ file: document.fileName, top: getTop(document), configured });
        const result = await check(commands, document.fileName, code, signal);
        if (!result) return;
        if (result.missing) {
            warnOnce(configured ? `norminette was not found at ${configured}.` : "norminette was not found, so norm errors are not shown.");
        } else if (result.failure) {
            warnOnce(`norminette could not check the code: ${result.failure}`);
        } else if (result.complete || !typing) {
            show(document, code.split(/\r?\n/), result.errors);
        }
    };

    const schedule = (document, typing = false) => {
        if (!isChecked(document)) return;
        cancel(document);
        if (!getConfig(document).get("enabled")) {
            show(document, [], []);
            return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => update(document, typing, controller.signal), typing ? DELAY : 0);
        pending.set(document, { timer, controller });
    };

    const scheduleNew = () => {
        for (const { document } of vscode.window.visibleTextEditors) if (!pending.has(document)) schedule(document);
    };

    context.subscriptions.push(
        diagnostics,
        errorLine,
        noticeLine,
        messages,
        { dispose: () => [...pending.keys()].forEach(cancel) },
        vscode.window.onDidChangeVisibleTextEditors((editors) => {
            editors.forEach(draw);
            scheduleNew();
        }),
        vscode.workspace.onDidChangeTextDocument(({ document, contentChanges }) => {
            const groups = marked.get(document);
            if (groups) marked.set(document, moveLines(groups, contentChanges));
            if (contentChanges.length && getConfig(document).get("run") === "onType") schedule(document, true);
        }),
        vscode.workspace.onDidSaveTextDocument((document) => schedule(document)),
        vscode.workspace.onDidCloseTextDocument((document) => {
            cancel(document);
            marked.delete(document);
            diagnostics.delete(document.uri);
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (!event.affectsConfiguration(SECTION)) return;
            warned.clear();
            [...pending.keys()].forEach((document) => schedule(document));
            scheduleNew();
        })
    );
    scheduleNew();
}

module.exports = { registerNorminette };
