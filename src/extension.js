const path = require("path");
const vscode = require("vscode");
const { renderHeader, updateHeader, supportsLanguage } = require("./header");
const { registerLineCounter } = require("./lineCounterView");
const { registerNorminette } = require("./norminetteView");

const HEADER_LINES = 11;

/** Read the login and email: our settings, then the 42 Header extension's, then $USER. */
function getIdentity(document) {
    const config = vscode.workspace.getConfiguration(undefined, document.uri);
    const read = (key) => String(config.get(key) || "").trim();

    const user = read("42-toolkit.header.username") || read("42header.username") || process.env.USER || "marvin";
    const email = read("42-toolkit.header.email") || read("42header.email") || `${user}@student.42.fr`;
    return { user, email };
}

/** Format a date as the header does, in local time: 1970/01/01 00:00:00. */
function formatDate(date) {
    const two = (number) => String(number).padStart(2, "0");
    return `${date.getFullYear()}/${two(date.getMonth() + 1)}/${two(date.getDate())} `
        + `${two(date.getHours())}:${two(date.getMinutes())}:${two(date.getSeconds())}`;
}

function getInfo(document) {
    const { user, email } = getIdentity(document);
    const now = formatDate(new Date());
    return { filename: path.basename(document.fileName), user, email, createdAt: now, createdBy: user, updatedAt: now };
}

/** Return the edits that refresh the header, touching only the lines that change. */
function getUpdateEdits(document) {
    const lines = [];
    for (let i = 0; i < Math.min(HEADER_LINES, document.lineCount); i++) lines.push(document.lineAt(i).text);

    const updated = updateHeader(lines, document.languageId, getInfo(document));
    if (!updated) return null;
    return updated.flatMap((text, i) =>
        text === lines[i] ? [] : [vscode.TextEdit.replace(document.lineAt(i).range, text)]);
}

async function insertHeader() {
    const document = vscode.window.activeTextEditor?.document;
    if (!document) return;
    if (!supportsLanguage(document.languageId)) {
        vscode.window.showInformationMessage(`42 Toolkit has no header for ${document.languageId} files.`);
        return;
    }

    const edits = getUpdateEdits(document) ?? [vscode.TextEdit.insert(
        new vscode.Position(0, 0),
        renderHeader(document.languageId, getInfo(document)).join("\n") + "\n\n"
    )];
    const change = new vscode.WorkspaceEdit();
    change.set(document.uri, edits);
    await vscode.workspace.applyEdit(change);
}

function updateOnSave(event) {
    const { document } = event;
    if (!document.isDirty || !supportsLanguage(document.languageId)) return;
    // The 42 Header extension updates on save too; two updates would collide.
    if (vscode.extensions.getExtension("kube.42header")) return;

    const edits = getUpdateEdits(document);
    if (edits) event.waitUntil(Promise.resolve(edits));
}

function activate(context) {
    context.subscriptions.push(
        vscode.commands.registerCommand("42-toolkit.insertHeader", insertHeader),
        vscode.workspace.onWillSaveTextDocument(updateOnSave)
    );
    registerLineCounter(context);
    registerNorminette(context);
}

module.exports = { activate };
