const vscode = require("vscode");
const { findFunctions, describe } = require("./lineCounter");

const SECTION = "42-toolkit.lineCounter";
const COLORS = { ok: "editorCodeLens.foreground", near: "editorWarning.foreground", over: "editorError.foreground" };

// The norm limits C functions; VS Code opens .h files as C++.
const isC = (document) => document.languageId === "c"
    || (document.languageId === "cpp" && document.fileName.endsWith(".h"));

/** Return where and how to show each count: beside a line, or on a line of its own above one. */
function getCounts(document) {
    const config = vscode.workspace.getConfiguration(SECTION, document.uri);
    if (!isC(document) || !config.get("enabled")) return [];

    const style = config.get("style");
    const position = config.get("position");
    return findFunctions(document.getText()).map(({ startLine, openLine, closeLine, count }) => {
        const shown = describe(count, style);
        if (position === "above") return { ...shown, above: startLine };
        // Without a line after the function there is nowhere below to draw.
        if (position === "below" && closeLine + 1 < document.lineCount) return { ...shown, above: closeLine + 1 };
        return { ...shown, beside: position === "openingBrace" ? openLine : closeLine };
    });
}

/** Draw the counts that go beside a brace. */
function draw(editor, types) {
    const ranges = { ok: [], near: [], over: [] };
    for (const { level, text, beside } of getCounts(editor.document)) {
        if (beside === undefined) continue;
        const { end } = editor.document.lineAt(beside).range;
        ranges[level].push({ range: new vscode.Range(end, end), renderOptions: { after: { contentText: text } } });
    }
    for (const level of Object.keys(types)) editor.setDecorations(types[level], ranges[level]);
}

/** Show the counts that have a line of their own. */
function provideCodeLenses(document) {
    return getCounts(document).filter(({ above }) => above !== undefined).map(({ level, text, above }) =>
        new vscode.CodeLens(new vscode.Range(above, 0, above, 0), {
            title: (level === "over" ? "$(warning) " : "") + text,
            command: ""
        }));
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
    const refresh = new vscode.EventEmitter();

    context.subscriptions.push(
        ...Object.values(types),
        refresh,
        vscode.languages.registerCodeLensProvider(["c", "cpp"], { onDidChangeCodeLenses: refresh.event, provideCodeLenses }),
        vscode.window.onDidChangeVisibleTextEditors(drawAll),
        vscode.workspace.onDidOpenTextDocument(drawAll), // also fires when the language of a file changes
        vscode.workspace.onDidChangeTextDocument(({ document }) => {
            for (const editor of vscode.window.visibleTextEditors) if (editor.document === document) draw(editor, types);
        }),
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (!event.affectsConfiguration(SECTION)) return;
            drawAll();
            refresh.fire();
        })
    );
    drawAll();
}

module.exports = { registerLineCounter };
