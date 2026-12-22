const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { findCommands, findRoot, getSpan, groupByLine, holdBack, mergeGroups, moveLines, check } = require("../src/linter");
const norminette = require("../src/norminette");
const flake8 = require("../src/flake8");
const mypy = require("../src/mypy");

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

test("looks for the tool in the PATH, then through uvx", () => {
    assert.deepEqual(findCommands({ name: "mypy", file: path.join(folder, "a.py"), top: folder }), [["mypy"], ["uvx", "mypy"]]);
});

test("prefers the closest virtual environment", () => {
    const outer = fakeCommand("42/.venv/bin/norminette", "");
    const inner = fakeCommand("42/libft/venv/bin/norminette", "");
    const find = (file) => findCommands({ name: "norminette", file: path.join(folder, file), top: folder }).slice(0, -2);
    assert.deepEqual(find("42/cursus/a.c"), [[outer]]);
    assert.deepEqual(find("42/libft/src/a.c"), [[inner], [outer]]);
});

test("does not look for virtual environments above the top folder", () => {
    fakeCommand("shared/.venv/bin/norminette", "");
    const top = path.join(folder, "shared/project");
    assert.equal(findCommands({ name: "norminette", file: path.join(top, "src/a.c"), top }).length, 2);
    assert.equal(findCommands({ name: "norminette", file: path.join(folder, "shared/other/a.c"), top }).length, 2);
});

test("uses only the configured path when there is one", () => {
    const find = (configured) => findCommands({ name: "norminette", file: path.join(folder, "a.c"), top: folder, configured });
    assert.deepEqual(find("/opt/norminette"), [["/opt/norminette"]]);
    assert.deepEqual(find("~/bin/norminette"), [[path.join(os.homedir(), "bin/norminette")]]);
});

test("passes the code as an argument, by kind of file", () => {
    assert.deepEqual(norminette.buildArgs({ file: "/a/b.c", code: "int\ta;\n" }), ["--format", "json", "--filename=/a/b.c", "--cfile=int\ta;\n"]);
    assert.equal(norminette.buildArgs({ file: "/a/b.h", code: "x" }).at(-1), "--hfile=x");
});

test("sends CRLF files as norminette reads them from the disk", () => {
    assert.equal(norminette.buildArgs({ file: "a.c", code: "a\r\nb\r\n" }).at(-1), "--cfile=a\nb\n");
});

test("reads the errors and notices", () => {
    const text = output([
        error("RETURN_PARENTHESIS", [{ lineno: 6, column: 12, length: null, hint: null }]),
        error("GLOBAL_VAR_DETECTED", [{ lineno: 1, column: 1, length: 3, hint: null }], "Notice")
    ]);
    assert.deepEqual(norminette.parse(text), { complete: true, errors: [
        { name: "RETURN_PARENTHESIS", text: "RETURN_PARENTHESIS text", notice: false, line: 6, column: 12, length: 0 },
        { name: "GLOBAL_VAR_DETECTED", text: "GLOBAL_VAR_DETECTED text", notice: true, line: 1, column: 1, length: 3 }
    ] });
});

test("knows when norminette could not parse the code", () => {
    const result = norminette.parse(output([error("PARSING_ERROR")]));
    assert.equal(result.complete, false);
    assert.deepEqual([result.errors[0].line, result.errors[0].column], [1, 1]);
});

test("output that is not JSON is rejected", () => {
    for (const text of ["", "a.c: OK!", "{}", "null"]) assert.equal(norminette.parse(text), null);
});

test("columns count each tab up to the next multiple of 4", () => {
    assert.deepEqual(getSpan("\tint x = 1;", 8, 0, 4), [4, 5]);
    assert.deepEqual(getSpan("\treturn 0;", 12, 0, 4), [8, 9]);
    assert.deepEqual(getSpan("int\tmain(void)", 5, 0, 4), [4, 8]);
});

test("underlines the whole word, the run of spaces or one symbol", () => {
    assert.deepEqual(getSpan("\tfor (;;)", 5, 0, 4), [1, 4]);
    assert.deepEqual(getSpan("a   = b;", 2, 0, 4), [1, 4]);
    assert.deepEqual(getSpan("a == b;", 3, 0, 4), [2, 3]);
});

test("a known length wins over the word", () => {
    assert.deepEqual(getSpan("a == b;", 3, 2, 4), [2, 4]);
});

test("a column past the end underlines the last character", () => {
    assert.deepEqual(getSpan("x++;", 40, 0, 4), [3, 4]);
    assert.deepEqual(getSpan("", 1, 0, 4), [0, 0]);
});

test("Python tools count a tab as one column", () => {
    assert.deepEqual(getSpan("\tab = 1", 2, 0, 1), [1, 3]);
});

test("an endless length stops at the end of the line", () => {
    assert.deepEqual(getSpan("def f(x):", 1, Infinity, 1), [0, 9]);
});

test("checks the code with the first command that exists", async () => {
    const command = fakeCommand("echo", `
        const code = process.argv.find((arg) => arg.startsWith("--cfile=")).slice(8);
        console.log(JSON.stringify({ files: [{ errors: [{ name: code, text: "", level: "Error", highlights: [] }] }] }));
        process.exitCode = 1;`);
    const result = await check(norminette, [[path.join(folder, "missing")], [command]], "a.c", "é \"$HOME\"\n");
    assert.equal(result.errors[0].name, "é \"$HOME\"\n");
});

test("an empty file has no errors and starts nothing", async () => {
    assert.deepEqual(await check(norminette, [[path.join(folder, "missing")]], "a.c", ""), { complete: true, errors: [] });
});

test("reports that no command exists", async () => {
    assert.deepEqual(await check(norminette, [[path.join(folder, "missing")]], "a.c", "x"), { missing: true });
});

test("reports the last line of a failure", async () => {
    const command = fakeCommand("old", "console.error('usage: x\\nerror: unrecognized arguments: --format'); process.exitCode = 2;");
    assert.deepEqual(await check(norminette, [[command]], "a.c", "x"), { failure: "error: unrecognized arguments: --format" });
});

test("a cancelled check returns nothing", async () => {
    const command = fakeCommand("slow", "setTimeout(() => {}, 20000);");
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 100);
    assert.equal(await check(norminette, [[command]], "a.c", "x", { signal: controller.signal }), null);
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

test("new errors on the line being typed are held back", () => {
    const [typed, known, other, last] = [
        { name: "A", line: 3 }, { name: "B", line: 3 }, { name: "A", line: 1 }, { name: "C", line: 9 }
    ];
    const shown = [{ row: 2, errors: [{ name: "B", line: 7 }] }, { row: 0, errors: [{ name: "A", line: 1 }] }];
    const errors = [typed, known, other, last];
    assert.deepEqual(holdBack(errors, shown, [2], 5), { visible: [known, other, last], held: [typed] });
    assert.deepEqual(holdBack(errors, [], [2, 4], 5), { visible: [other], held: [typed, known, last] });
    assert.deepEqual(holdBack(errors, [], [], 5), { visible: errors, held: [] });
});

test("the errors of several tools on a line are merged", () => {
    const group = (row, notice, ...errors) => ({ row, notice, errors });
    assert.deepEqual(mergeGroups([[group(1, false, "a"), group(4, true, "b")], [group(4, false, "c"), group(4, true, "d")], []]), [
        group(1, false, "a"), group(4, false, "b", "c", "d")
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

test("the root is the closest folder with a project file", () => {
    const at = (name) => path.join(folder, "root", name);
    fs.mkdirSync(at("app/pkg/sub"), { recursive: true });
    fs.writeFileSync(at("app/Makefile"), "");
    assert.equal(findRoot(at("app/pkg/sub/a.py"), folder), at("app"));
    assert.equal(findRoot(at("app/pkg/sub/a.py"), at("app/pkg")), at("app/pkg"));
    assert.equal(findRoot("/elsewhere/a.py", folder), "/elsewhere");
});

test("flake8 reads the code from its input and the options of the user", async () => {
    const command = fakeCommand("flake8", `
        let code = "";
        process.stdin.on("data", (part) => code += part).on("end", () => {
            console.log("3:5:E1:" + code.trim() + "|" + process.argv.slice(2).filter((arg) => /max|name|^-$/.test(arg)).join(" ") + "|" + process.cwd());
            process.exitCode = 1;
        });`);
    const cwd = fs.realpathSync(folder);
    const result = await check(flake8, [[command]], "/a/b.py", "é = 1\n", { args: ["--max-line-length=100"], cwd });
    assert.deepEqual(result.errors, [
        { name: "E1", text: `é = 1|--max-line-length=100 --stdin-display-name=/a/b.py -|${cwd}`, notice: false, line: 3, column: 5, length: 0 }
    ]);
});

test("flake8 output is read line by line", () => {
    const parse = (stdout, status) => flake8.parse(stdout, { status });
    assert.deepEqual(parse("", 0), { complete: true, errors: [] });
    assert.deepEqual(parse("1:9:E203:whitespace before ':'\n1\n", 1).errors.map(({ name, text }) => [name, text]), [["E203", "whitespace before ':'"]]);
    assert.equal(parse("1:8:E999:SyntaxError: invalid syntax\n", 1).complete, false);
    assert.equal(parse("", 1), null);
    assert.equal(parse("", 2), null);
});

test("mypy checks a copy of the code, removed afterwards", async () => {
    const command = fakeCommand("mypy", `
        const fs = require("fs");
        const at = process.argv.indexOf("--shadow-file");
        const [file, copy] = process.argv.slice(at + 1);
        console.log(JSON.stringify({ file, line: 1, column: 0, end_line: 1, end_column: 1, severity: "error", code: copy, message: fs.readFileSync(copy, "utf8") }));
        process.exitCode = 1;`);
    const { errors: [found] } = await check(mypy, [[command]], "/a/b.py", "é = 1\n", { cache: "/cache", cwd: folder });
    assert.equal(found.text, "é = 1\n");
    assert.equal(fs.existsSync(path.dirname(found.name)), false);
});

test("mypy keeps its cache out of the project, and the options of the user", () => {
    const args = mypy.buildArgs({ file: "/a/b.py", copy: "/tmp/c.py", cache: "/cache", args: ["--strict"] });
    assert.deepEqual(args, ["--strict", "--output=json", "--cache-dir=/cache", "--shadow-file", "/a/b.py", "/tmp/c.py", "/a/b.py"]);
});

test("mypy output keeps the errors of this file only", () => {
    const line = (values) => JSON.stringify({ file: "src/a.py", line: 2, column: 4, end_line: 2, end_column: 7, message: "m", hint: null, code: "c", severity: "error", ...values });
    const parse = (lines, status = 1) => mypy.parse(lines.join("\n"), { status, file: "/p/src/a.py", cwd: "/p" });
    assert.deepEqual(parse([line(), line({ file: "src/b.py" }), line({ file: "/p/src/a.py", severity: "note", end_line: 9 })]), { complete: true, errors: [
        { name: "c", text: "m", notice: false, line: 2, column: 5, length: 3 },
        { name: "c", text: "m", notice: true, line: 2, column: 5, length: Infinity }
    ] });
    assert.deepEqual(parse([], 0), { complete: true, errors: [] });
    assert.equal(parse([line({ code: "syntax" })], 2).complete, false);
    assert.deepEqual(parse([line({ file: "src/b.py", code: "syntax" })], 2), { complete: false, errors: [] });
    assert.equal(parse(["mypy: error"], 2), null);
    assert.equal(parse([], 2), null);
});
