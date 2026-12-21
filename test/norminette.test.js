const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { findCommands, buildArgs, parseOutput, getSpan, groupByLine, moveLines, check } = require("../src/norminette");

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "42-toolkit-"));
test.after(() => fs.rmSync(folder, { recursive: true }));

/** Create an executable that stands for norminette and runs `code` in Node.js. */
function fakeCommand(name, code) {
    const file = path.join(folder, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `#!${process.execPath}\n${code}`, { mode: 0o755 });
    return file;
}
const output = (errors) => JSON.stringify({ files: [{ path: "a.c", status: "Error", errors }] });
const error = (name, highlights = [], level = "Error") => ({ name, text: `${name} text`, level, highlights });

test("looks for norminette in the PATH, then through uvx", () => {
    assert.deepEqual(findCommands({ file: path.join(folder, "a.c"), top: folder }), [["norminette"], ["uvx", "norminette"]]);
});

test("prefers the closest virtual environment", () => {
    const outer = fakeCommand("42/.venv/bin/norminette", "");
    const inner = fakeCommand("42/libft/venv/bin/norminette", "");
    const find = (file) => findCommands({ file: path.join(folder, file), top: folder }).slice(0, -2);
    assert.deepEqual(find("42/cursus/a.c"), [[outer]]);
    assert.deepEqual(find("42/libft/src/a.c"), [[inner], [outer]]);
});

test("does not look for virtual environments above the top folder", () => {
    fakeCommand("shared/.venv/bin/norminette", "");
    const top = path.join(folder, "shared/project");
    assert.equal(findCommands({ file: path.join(top, "src/a.c"), top }).length, 2);
    assert.equal(findCommands({ file: path.join(folder, "shared/other/a.c"), top }).length, 2);
});

test("uses only the configured path when there is one", () => {
    const find = (configured) => findCommands({ file: path.join(folder, "a.c"), top: folder, configured });
    assert.deepEqual(find("/opt/norminette"), [["/opt/norminette"]]);
    assert.deepEqual(find("~/bin/norminette"), [[path.join(os.homedir(), "bin/norminette")]]);
});

test("passes the code as an argument, by kind of file", () => {
    assert.deepEqual(buildArgs("/a/b.c", "int\ta;\n"), ["--format", "json", "--filename=/a/b.c", "--cfile=int\ta;\n"]);
    assert.equal(buildArgs("/a/b.h", "x").at(-1), "--hfile=x");
});

test("sends CRLF files as norminette reads them from the disk", () => {
    assert.equal(buildArgs("a.c", "a\r\nb\r\n").at(-1), "--cfile=a\nb\n");
});

test("reads the errors and notices", () => {
    const text = output([
        error("RETURN_PARENTHESIS", [{ lineno: 6, column: 12, length: null, hint: null }]),
        error("GLOBAL_VAR_DETECTED", [{ lineno: 1, column: 1, length: 3, hint: null }], "Notice")
    ]);
    assert.deepEqual(parseOutput(text), { complete: true, errors: [
        { name: "RETURN_PARENTHESIS", text: "RETURN_PARENTHESIS text", notice: false, line: 6, column: 12, length: 0 },
        { name: "GLOBAL_VAR_DETECTED", text: "GLOBAL_VAR_DETECTED text", notice: true, line: 1, column: 1, length: 3 }
    ] });
});

test("knows when norminette could not parse the code", () => {
    const result = parseOutput(output([error("PARSING_ERROR")]));
    assert.equal(result.complete, false);
    assert.deepEqual([result.errors[0].line, result.errors[0].column], [1, 1]);
});

test("output that is not JSON is rejected", () => {
    for (const text of ["", "a.c: OK!", "{}", "null"]) assert.equal(parseOutput(text), null);
});

test("columns count each tab up to the next multiple of 4", () => {
    assert.deepEqual(getSpan("\tint x = 1;", 8), [4, 5]);
    assert.deepEqual(getSpan("\treturn 0;", 12), [8, 9]);
    assert.deepEqual(getSpan("int\tmain(void)", 5), [4, 8]);
});

test("underlines the whole word, the run of spaces or one symbol", () => {
    assert.deepEqual(getSpan("\tfor (;;)", 5), [1, 4]);
    assert.deepEqual(getSpan("a   = b;", 2), [1, 4]);
    assert.deepEqual(getSpan("a == b;", 3), [2, 3]);
});

test("a known length wins over the word", () => {
    assert.deepEqual(getSpan("a == b;", 3, 2), [2, 4]);
});

test("a column past the end underlines the last character", () => {
    assert.deepEqual(getSpan("x++;", 40), [3, 4]);
    assert.deepEqual(getSpan("", 1), [0, 0]);
});

test("checks the code with the first command that exists", async () => {
    const command = fakeCommand("echo", `
        const code = process.argv.find((arg) => arg.startsWith("--cfile=")).slice(8);
        console.log(JSON.stringify({ files: [{ errors: [{ name: code, text: "", level: "Error", highlights: [] }] }] }));
        process.exitCode = 1;`);
    const result = await check([[path.join(folder, "missing")], [command]], "a.c", "é \"$HOME\"\n");
    assert.equal(result.errors[0].name, "é \"$HOME\"\n");
});

test("an empty file has no errors and starts nothing", async () => {
    assert.deepEqual(await check([[path.join(folder, "missing")]], "a.c", ""), { complete: true, errors: [] });
});

test("reports that no command exists", async () => {
    assert.deepEqual(await check([[path.join(folder, "missing")]], "a.c", "x"), { missing: true });
});

test("reports the last line of a failure", async () => {
    const command = fakeCommand("old", "console.error('usage: x\\nerror: unrecognized arguments: --format'); process.exitCode = 2;");
    assert.deepEqual(await check([[command]], "a.c", "x"), { failure: "error: unrecognized arguments: --format" });
});

test("a cancelled check returns nothing", async () => {
    const command = fakeCommand("slow", "setTimeout(() => {}, 20000);");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    assert.equal(await check([[command]], "a.c", "x", controller.signal), null);
});

test("errors on the same line are shown together", () => {
    const at = (line, name, notice = false) => ({ line, name, notice });
    const [a, b, c, d] = [at(3, "A"), at(1, "B", true), at(3, "C", true), at(9, "D")];
    assert.deepEqual(groupByLine([a, b, c, d], 5), [
        { row: 2, notice: false, errors: [a, c] },
        { row: 0, notice: true, errors: [b] },
        { row: 4, notice: false, errors: [d] }
    ]);
});

test("lines follow the edits made above them", () => {
    const change = (startLine, startCharacter, endLine, text) =>
        ({ range: { start: { line: startLine, character: startCharacter }, end: { line: endLine, character: 0 } }, text });
    const move = (rows, ...changes) => moveLines(rows.map((row) => ({ row })), changes).map(({ row }) => row);
    assert.deepEqual(move([1, 5], change(3, 2, 3, "\n\n")), [1, 7]);
    assert.deepEqual(move([1, 3, 5], change(2, 0, 4, "")), [1, 2, 3]);
    assert.deepEqual(move([3], change(3, 0, 3, "\n")), [4]);
    assert.deepEqual(move([3], change(3, 4, 3, "\n")), [3]);
    assert.deepEqual(move([9], change(6, 1, 6, "\n"), change(2, 1, 2, "\n")), [11]);
});
