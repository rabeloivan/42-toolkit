const vscode = require("vscode");
const { findFunctions, describe } = require("./lineCounter");

const SECTION = "42-toolkit.lineCounter";
const COLORS = { ok: "editorCodeLens.foreground", near: "editorWarning.foreground", over: "editorError.foreground" };

// The norm limits C functions; VS Code opens .h files as C++.
const isC = (document) => document.languageId === "c"
    || (document.languageId === "cpp" && document.fileName.endsWith(".h"));

/** Return each count with the line of the brace it goes beside. */
function getCounts(document) {
    const config = vscode.workspace.getConfiguration(SECTION, document.uri);
    if (!isC(document) || !config.get("enabled")) return [];

    const style = config.get("style");
    const atClosing = config.get("position") === "closingBrace";
    return findFunctions(document.getText()).map(({ openLine, closeLine, count }) => (
        { ...describe(count, style), line: atClosing ? closeLine : openLine }
    ));
}

function draw(editor, types) {
    const ranges = { ok: [], near: [], over: [] };
    for (const { level, text, line } of getCounts(editor.document)) {
        const { end } = editor.document.lineAt(line).range;
        ranges[level].push({ range: new vscode.Range(end, end), renderOptions: { after: { contentText: text } } });
    }
    for (const level of Object.keys(types)) editor.setDecorations(types[level], ranges[level]);
}

function registerLineCounter(context) {
    const types = Object.fromEntries(Object.entries(COLORS).map(([level, color]) => [
        level,
        vscode.window.createTextEditorDecorationType({
            after: { color: new vscode.ThemeColor(color), margin: "0 0 0 3ch" },
            rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
        })
    ]));
    const drawAll = () => vscode.window.visibleTextEditors.forEach((editor) => draw(editor, types));

    context.subscriptions.push(
        ...Object.values(types),
        vscode.window.onDidChangeVisibleTextEditors(drawAll),
        vscode.workspace.onDidOpenTextDocument(drawAll), // also fires when the language of a file changes
        vscode.workspace.onDidChangeTextDocument(({ document }) => {
            for (const editor of vscode.window.visibleTextEditors) if (editor.document === document) draw(editor, types);
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (event.affectsConfiguration(SECTION)) drawAll();
        })
    );
    drawAll();
}

module.exports = { registerLineCounter };
