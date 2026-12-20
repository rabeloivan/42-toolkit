const test = require("node:test");
const assert = require("node:assert/strict");
const { findFunctions, describe } = require("../src/lineCounter");

const body = (count) => Array(count).fill("\tx++;").join("\n");
const counts = (text) => findFunctions(text).map((found) => found.count);

test("counts the lines between the braces", () => {
    assert.deepEqual(findFunctions(`int\tft_one(void)\n{\n${body(16)}\n}\n`), [
        { startLine: 0, openLine: 1, closeLine: 18, count: 16 }
    ]);
});

test("handles empty bodies, CRLF and a missing final newline", () => {
    assert.deepEqual(counts("void\tf(void)\n{\n}"), [0]);
    assert.deepEqual(counts("void\tf(void)\r\n{\r\n\tx++;\r\n\r\n}"), [2]);
    assert.deepEqual(counts("void\tf(void) { x++; }"), [0]);
});

test("finds every function and where its signature starts", () => {
    const text = "#include <a.h>\n\n// note\nstatic int\tf(int a,\n\t\t\tint b)\n{\n\tg();\n}\n\nvoid\tg(void)\n{\n\tif (a)\n\t{\n\t\tb();\n\t}\n}\n";
    assert.deepEqual(findFunctions(text), [
        { startLine: 3, openLine: 5, closeLine: 7, count: 1 },
        { startLine: 9, openLine: 10, closeLine: 15, count: 4 }
    ]);
});

test("ignores braces in strings, characters, comments and macros", () => {
    const text = [
        "#define OPEN() {", "#define LONG(x) \\", "\tdo { \\", "\t\tx; {", "",
        "void\tf(void)", "{", "\tputs(\"}\\\"}\");", "\tc = '}';", "\td = '\\'';", "\t// }", "\t/* }", "\t} */", "}"
    ].join("\n");
    assert.deepEqual(counts(text), [6]);
});

test("ignores structs, enums, initializers and prototypes", () => {
    const text = "typedef struct s_a\n{\n\tint\tx;\n}\tt_a;\n\nenum e\n{\n\tA\n};\n\nint\tg_a[] = {\n\t1\n};\n\nint\tf(void);\n";
    assert.deepEqual(counts(text), []);
});

test("braces split between #if and #else do not break the count", () => {
    const text = "void\tf(void)\n{\n#ifdef A\n\tif (a) {\n#else\n\tif (b) {\n#endif\n\t}\n}\n\nvoid\tg(void)\n{\n\tx++;\n}\n";
    assert.deepEqual(counts(text), [6, 1]);
});

test("an unfinished function is not counted", () => {
    assert.deepEqual(counts("void\tf(void)\n{\n\tx++;\n"), []);
});

test("describes the count in each style", () => {
    assert.deepEqual(describe(16, "number"), { level: "ok", text: "16/25" });
    assert.deepEqual(describe(16, "bar"), { level: "ok", text: "▰▰▰▰▰▰▱▱▱▱ 16/25" });
    assert.deepEqual(describe(16, "text"), { level: "ok", text: "16/25 lines" });
    assert.deepEqual(describe(28, "number"), { level: "over", text: "28/25  3 over" });
    assert.deepEqual(describe(28, "bar"), { level: "over", text: "▰▰▰▰▰▰▰▰▰▰ 28/25  3 over" });
    assert.deepEqual(describe(28, "text"), { level: "over", text: "28/25 lines, 3 over" });
});

test("warns near the limit and above it", () => {
    const level = (count) => describe(count, "number").level;
    assert.deepEqual([0, 20, 21, 25, 26].map(level), ["ok", "ok", "near", "near", "over"]);
});

test("the bar is full only at the limit", () => {
    const cells = (count) => describe(count, "bar").text.split(" ")[0];
    assert.equal(cells(0), "▱▱▱▱▱▱▱▱▱▱");
    assert.equal(cells(24), "▰▰▰▰▰▰▰▰▰▱");
    assert.equal(cells(25), "▰▰▰▰▰▰▰▰▰▰");
});
