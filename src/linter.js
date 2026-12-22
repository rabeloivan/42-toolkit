// Finds and runs norminette, flake8 and mypy, and places their errors. Nothing here depends on VS Code.
//
// Each tool is an object with its `name`, the `files` it checks, the width of a `tab` in its columns,
// `buildArgs`, and `parse`, which returns { complete, errors }, or null for an answer it cannot read.
// `complete` is false when the code could not be parsed: the other errors are then missing.

const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const TIMEOUT = 60000; // the first run through uvx downloads the tool
const PROJECT_FILES = [".git", "Makefile", "pyproject.toml", "setup.cfg", "tox.ini", ".flake8", "mypy.ini", ".mypy.ini"];

/** Return the folders from the one of `file` up to `top`, or none when `file` is outside `top`. */
function getFolders(file, top) {
    const relative = path.relative(top, path.dirname(file));
    if (relative === ".." || relative.startsWith(`..${path.sep}`)) return [];
    const folders = [path.dirname(file)];
    while (path.relative(top, folders.at(-1))) folders.push(path.dirname(folders.at(-1)));
    return folders;
}

/**
 * Return the commands to try for a tool, best first: only `configured` when it is set; otherwise
 * the virtual environments from the folder of `file` up to `top`, then the PATH, then uvx.
 */
function findCommands({ name, file, top, configured }) {
    if (configured) return [[configured.replace(/^~(?=\/)/, os.homedir())]];
    const installed = getFolders(file, top)
        .flatMap((folder) => [".venv", "venv"].map((environment) => path.join(folder, environment, "bin", name)))
        .filter((command) => fs.existsSync(command));
    return [...installed.map((command) => [command]), [name], ["uvx", name]];
}

/** Return the folder to run a tool from: the closest one with a project file, or else `top`. */
function findRoot(file, top) {
    const folders = getFolders(file, top);
    return folders.find((folder) => PROJECT_FILES.some((name) => fs.existsSync(path.join(folder, name))))
        ?? folders.at(-1) ?? path.dirname(file);
}

/** Return the [start, end] characters to underline for a column that counts from 1, with tabs of `tab` columns. */
function getSpan(line, column, length, tab) {
    let start = 0;
    for (let at = 1; start < line.length; start++) {
        const next = line[start] === "\t" ? at + tab - (at - 1) % tab : at + 1;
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

const getRow = ({ line }, lineCount) => Math.min(line, lineCount) - 1;

/**
 * Split the errors in { visible, held }: held are those on `rows`, the lines being typed, unless
 * `shown`, the groups on screen, already has an error with the same name on that line.
 */
function holdBack(errors, shown, rows, lineCount) {
    const isShown = (row, name) => shown.some((group) => group.row === row && group.errors.some((error) => error.name === name));
    const [visible, held] = [[], []];
    for (const error of errors) {
        const row = getRow(error, lineCount);
        (rows.includes(row) && !isShown(row, error.name) ? held : visible).push(error);
    }
    return { visible, held };
}

/** Join the errors of each line as { row, notice, errors }; `notice` when none of them is an error. */
function groupByLine(errors, lineCount) {
    const groups = new Map();
    for (const error of errors) {
        const row = getRow(error, lineCount);
        const group = groups.get(row) ?? { row, notice: true, errors: [] };
        group.notice &&= error.notice;
        group.errors.push(error);
        groups.set(row, group);
    }
    return [...groups.values()];
}

/** Merge the groups that several tools have on the same row. */
function mergeGroups(lists) {
    const merged = new Map();
    for (const { row, notice, errors } of lists.flat()) {
        const group = merged.get(row);
        merged.set(row, group ? { row, notice: group.notice && notice, errors: [...group.errors, ...errors] } : { row, notice, errors });
    }
    return [...merged.values()];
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

function run([command, ...args], { input = "", cwd = os.homedir(), signal }) {
    return new Promise((resolve) => {
        const env = { ...process.env, PYTHONIOENCODING: "utf-8" };
        const options = { signal, cwd, env, timeout: TIMEOUT, maxBuffer: 16 * 1024 * 1024 };
        try {
            const child = execFile(command, args, options, (error, stdout, stderr) => resolve({ error, stdout, stderr }));
            child.stdin.on("error", () => {}); // the tool stopped before reading everything
            child.stdin.end(input);
        } catch (error) { // such as a null character in the code
            resolve({ error, stdout: "", stderr: "" });
        }
    });
}

async function runFirst(tool, commands, file, code, options) {
    const args = tool.buildArgs({ ...options, file, code });
    for (const command of commands) {
        const { error, stdout, stderr } = await run([...command, ...args], { ...options, input: tool.readsInput ? code : "" });
        if (options.signal?.aborted) return null;
        if (error?.code === "ENOENT") continue;
        if (error?.killed) return { failure: "it took too long" };
        const result = tool.parse(stdout, { status: error?.code ?? 0, file, cwd: options.cwd });
        return result ?? { failure: String(stderr.trim().split("\n").at(-1) || stdout.trim().split("\n").at(-1) || error?.code || "unknown answer") };
    }
    return { missing: true };
}

/**
 * Check `code`, the text of `file`, with the first command that exists. `options` may have the extra
 * `args` of the user, the `cwd`, a `cache` folder and a `signal`. Return the result of the tool's
 * parse, { missing: true }, { failure: message }, or null when `signal` cancelled the check.
 */
async function check(tool, commands, file, code, options = {}) {
    if (!code) return { complete: true, errors: [] }; // norminette would check the current folder
    if (!tool.readsCopy) return runFirst(tool, commands, file, code, options);

    const folder = await fs.promises.mkdtemp(path.join(os.tmpdir(), "42-toolkit-"));
    try {
        const copy = path.join(folder, path.basename(file));
        await fs.promises.writeFile(copy, code);
        return await runFirst(tool, commands, file, code, { ...options, copy });
    } finally {
        await fs.promises.rm(folder, { recursive: true, force: true });
    }
}

module.exports = { findCommands, findRoot, getSpan, groupByLine, holdBack, mergeGroups, moveLines, check };
