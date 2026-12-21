// Finds norminette, runs it and reads its answer. Nothing here depends on VS Code.

const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const TAB = 4;
const TIMEOUT = 30000; // the first run through uvx downloads norminette

/**
 * Return the commands to try, best first: only `configured` when it is set; otherwise the virtual
 * environments from the folder of `file` up to `top`, then the PATH, then uvx.
 */
function findCommands({ file, top, configured }) {
    if (configured) return [[configured.replace(/^~(?=\/)/, os.homedir())]];

    const commands = [];
    let folder = path.dirname(file);
    const relative = path.relative(top, folder);
    if (relative !== ".." && !relative.startsWith(`..${path.sep}`)) {
        for (;; folder = path.dirname(folder)) {
            for (const name of [".venv", "venv"]) {
                const command = path.join(folder, name, "bin", "norminette");
                if (fs.existsSync(command)) commands.push([command]);
            }
            if (folder === path.resolve(top) || folder === path.dirname(folder)) break;
        }
    }
    return [...commands, ["norminette"], ["uvx", "norminette"]];
}

/** Return the arguments that check `code` without reading the file. */
function buildArgs(file, code) {
    const option = file.endsWith(".h") ? "--hfile" : "--cfile";
    return ["--format", "json", `--filename=${file}`, `${option}=${code.replace(/\r\n/g, "\n")}`];
}

/**
 * Read the JSON of norminette, or return null when it is something else. `complete` is false when
 * the code could not be parsed, as with a parenthesis still open: the other errors are then missing.
 */
function parseOutput(output) {
    let found;
    try {
        found = JSON.parse(output).files[0].errors;
    } catch {
        return null;
    }
    const errors = found.map(({ name, text, level, highlights: [place] }) => ({
        name, text, notice: level === "Notice", line: place?.lineno ?? 1, column: place?.column ?? 1, length: place?.length ?? 0
    }));
    return { complete: !errors.some(({ name }) => name === "PARSING_ERROR"), errors };
}

/** Return the [start, end] characters to underline for a column of norminette, which expands tabs. */
function getSpan(line, column, length = 0) {
    let start = 0;
    for (let at = 1; start < line.length; start++) {
        const next = line[start] === "\t" ? at + TAB - (at - 1) % TAB : at + 1;
        if (next > column) break;
        at = next;
    }
    if (start >= line.length) return [Math.max(0, line.length - 1), line.length];
    if (length > 0) return [start, Math.min(line.length, start + length)];

    const kind = [/\w/, /\s/].find((pattern) => pattern.test(line[start]));
    let end = start + 1;
    if (kind) {
        while (start > 0 && kind.test(line[start - 1])) start--;
        while (end < line.length && kind.test(line[end])) end++;
    }
    return [start, end];
}

/** Join the errors of each line as { row, notice, errors }; `notice` when none of them is an error. */
function groupByLine(errors, lineCount) {
    const groups = new Map();
    for (const error of errors) {
        const row = Math.min(error.line, lineCount) - 1;
        const group = groups.get(row) ?? { row, notice: true, errors: [] };
        group.notice &&= error.notice;
        group.errors.push(error);
        groups.set(row, group);
    }
    return [...groups.values()];
}

/** Return the groups on the rows they have after some edits, given as VS Code reports them. */
function moveLines(groups, changes) {
    return groups.map((group) => {
        let { row } = group;
        for (const { range: { start, end }, text } of changes) {
            const added = text.split("\n").length - 1;
            const pushedDown = row === start.line && row === end.line && start.character === 0 && end.character === 0;
            if (row > end.line || pushedDown) row += added - (end.line - start.line);
            else if (row > start.line) row = start.line;
        }
        return { ...group, row };
    });
}

function run([command, ...args], signal) {
    return new Promise((resolve) => {
        const options = { signal, cwd: os.homedir(), timeout: TIMEOUT, maxBuffer: 16 * 1024 * 1024 };
        try {
            execFile(command, args, options, (error, stdout, stderr) => resolve({ error, stdout, stderr }));
        } catch (error) { // such as a null character in the code
            resolve({ error, stdout: "", stderr: "" });
        }
    });
}

/**
 * Check `code` with the first command that exists. Return the result of parseOutput,
 * { missing: true }, { failure: message }, or null when `signal` cancelled the check.
 */
async function check(commands, file, code, signal) {
    if (!code) return { complete: true, errors: [] }; // norminette would check the current folder

    for (const command of commands) {
        const { error, stdout, stderr } = await run([...command, ...buildArgs(file, code)], signal);
        if (signal?.aborted) return null;
        if (error?.code === "ENOENT") continue;
        const reason = error?.killed ? "it took too long" : stderr.trim().split("\n").at(-1) || error?.code || "unknown answer";
        return parseOutput(stdout) ?? { failure: String(reason) };
    }
    return { missing: true };
}

module.exports = { findCommands, buildArgs, parseOutput, getSpan, groupByLine, moveLines, check };
