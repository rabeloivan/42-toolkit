/** Pass the code as an argument, so that code not saved yet is checked. */
function buildArgs({ file, code }) {
    const option = file.endsWith(".h") ? "--hfile" : "--cfile";
    return ["--format", "json", `--filename=${file}`, `${option}=${code.replace(/\r\n/g, "\n")}`];
}

function parse(output) {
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

module.exports = {
    name: "norminette",
    files: /\.[ch]$/,
    guide: "https://github.com/42school/norminette#readme",
    tab: 4,
    buildArgs,
    parse
};
