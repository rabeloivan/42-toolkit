const path = require("path");

/** Check `copy` in place of `file`, so that code not saved yet is checked with its imports. */
function buildArgs({ file, copy, cache, args = [] }) {
    return [...args, "--output=json", `--cache-dir=${cache}`, "--shadow-file", file, copy, file];
}

/** mypy also reports the imported files: only the errors of `file` are kept. */
function parse(output, { status, file, cwd }) {
    const found = output.split(/\r?\n/).flatMap((line) => {
        try {
            return line.startsWith("{") ? [JSON.parse(line)] : [];
        } catch {
            return [];
        }
    });
    if (status !== 0 && !found.length) return null;
    const errors = found.filter((error) => path.resolve(cwd, error.file) === file).map((error) => ({
        name: error.code ?? "mypy",
        text: error.hint ? `${error.message} ${error.hint}` : error.message,
        notice: error.severity === "note",
        line: Math.max(1, error.line),
        column: Math.max(0, error.column) + 1,
        length: error.end_line === error.line ? Math.max(0, error.end_column - error.column) : Infinity
    }));
    return { complete: status !== 2, errors }; // 2: a syntax error, here or in an import, stopped the check
}

module.exports = {
    name: "mypy",
    files: /\.py$/,
    guide: "https://mypy.readthedocs.io/en/stable/getting_started.html",
    tab: 1,
    readsCopy: true,
    inProject: true,
    buildArgs,
    parse
};
