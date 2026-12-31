// Draws the errors of the tools: painted lines, messages and underlines.

const vscode = require("vscode");
const { getSpan, groupByLine, mergeGroups, moveLines } = require("./linter");
const { TOOLS, getTools, getConfig } = require("./toolSettings");

function toDiagnostic(tool, lines, { name, text, notice, line, column, length }) {
    const row = Math.min(line, lines.length) - 1;
    const [start, end] = getSpan(lines[row], column, length, tool.tab);
    const severity = notice ? vscode.DiagnosticSeverity.Information : vscode.DiagnosticSeverity.Error;
    const diagnostic = new vscode.Diagnostic(new vscode.Range(row, start, row, end), text, severity);
    diagnostic.source = tool.name;
    diagnostic.code = name;
    return diagnostic;
}

const getLine = (document, { row }) => document.lineAt(Math.min(row, document.lineCount - 1));

/** Highlight the whole line; the messages show on hover. */
function toHighlight(document, group) {
    const hoverMessage = group.errors.map(({ name, text, source }) =>
        new vscode.MarkdownString().appendText(`${text}  ${source}(${name})`));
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

/** Create what shows the errors: show(tool, document, lines, errors), getShown, move, draw and forget. */
function createDisplay(context) {
    const errorLine = createLineType("toolkit42.norminette.errorLine", "editorOverviewRuler.errorForeground");
    const noticeLine = createLineType("toolkit42.norminette.noticeLine", "editorOverviewRuler.infoForeground");
    const messages = vscode.window.createTextEditorDecorationType({
        after: { color: new vscode.ThemeColor("editorCodeLens.foreground") },
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });
    const diagnostics = new Map(TOOLS.map((tool) => [tool, vscode.languages.createDiagnosticCollection(tool.name)]));
    const marked = new Map(TOOLS.map((tool) => [tool, new Map()])); // tool -> document -> groups of groupByLine
    context.subscriptions.push(errorLine, noticeLine, messages, ...diagnostics.values());

    const draw = (editor) => {
        const { document } = editor;
        const collect = (isShown) => mergeGroups(getTools(document)
            .filter((tool) => isShown(getConfig(tool, document))).map((tool) => marked.get(tool).get(document) ?? []));
        const highlighted = collect((config) => config.get("display") !== "underline");
        const written = collect((config) => config.get("inlineMessages"));

        const pick = (notice) => highlighted.filter((group) => group.notice === notice).map((group) => toHighlight(document, group));
        editor.setDecorations(errorLine, pick(false));
        editor.setDecorations(noticeLine, pick(true));

        // VS Code shows no hover where a line has no text, so an empty one gets invisible text.
        const blank = highlighted.filter((group) =>
            getLine(document, group).isEmptyOrWhitespace && !written.some(({ row }) => row === group.row));
        editor.setDecorations(messages, [
            ...written.map((group) => toText(document, group, group.errors.map(({ text }) => text).join(" · "))),
            ...blank.map((group) => toText(document, group, "\u00a0".repeat(80)))
        ]);
    };

    return {
        draw,
        getShown: (tool, document) => marked.get(tool).get(document) ?? [],
        show(tool, document, lines, errors) {
            const underline = getConfig(tool, document).get("display") === "underline";
            diagnostics.get(tool).set(document.uri, underline ? errors.map((error) => toDiagnostic(tool, lines, error)) : []);
            marked.get(tool).set(document, groupByLine(errors.map((error) => ({ ...error, source: tool.name })), lines.length));
            for (const editor of vscode.window.visibleTextEditors) if (editor.document === document) draw(editor);
        },
        move(document, changes) {
            for (const groups of marked.values()) if (groups.has(document)) groups.set(document, moveLines(groups.get(document), changes));
        },
        forget(document) {
            for (const groups of marked.values()) groups.delete(document);
            for (const collection of diagnostics.values()) collection.delete(document.uri);
        }
    };
}

module.exports = { createDisplay };
