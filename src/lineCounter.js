// Finds C functions and counts their lines as the norm does. Nothing here depends on VS Code.

const LIMIT = 25;
const NEAR = 20;
const BAR_CELLS = 10;

// The pieces of C code, tried in this order; a "#" starts a directive only when its line has no code before it.
const DIRECTIVE = /#(?:\\\r?\n|[^\n])*/y;
const PIECES = [
    ["newline", /\n/y],
    ["blank", /[^\S\n]+/y],
    ["comment", /\/\/[^\n]*|\/\*[^]*?(?:\*\/|$)/y],
    ["literal", /(["'])(?:\\[^]|(?!\1)[^\\\n])*(?:\1|\\$)?/y],
    ["code", /\w+|[^]/y]
];

const YIELDED = new Set(["directive", "literal", "code"]);

function matchPiece(text, at, lineHasCode) {
    const pieces = lineHasCode ? PIECES : [["directive", DIRECTIVE], ...PIECES];
    for (const [kind, pattern] of pieces) {
        pattern.lastIndex = at;
        const match = pattern.exec(text);
        if (match) return { kind, value: match[0] };
    }
}

/** Yield the directives, literals, words and other characters of the code, with the 0-based line where each starts. */
function* readCode(text) {
    let line = 0;
    let lineHasCode = false;
    for (let at = 0; at < text.length;) {
        const { kind, value } = matchPiece(text, at, lineHasCode);
        if (kind === "newline") lineHasCode = false;
        if (kind === "literal" || kind === "code") lineHasCode = true;
        if (YIELDED.has(kind)) yield { kind, value, line };
        line += value.split("\n").length - 1;
        at += value.length;
    }
}

/** Return the brace depth after a directive: each branch of an #if starts at the depth of the #if. */
function followDirective(directive, depth, conditions) {
    const [, name] = /^#\s*(\w*)/.exec(directive);
    if (name.startsWith("if")) conditions.push(depth);
    else if (name.startsWith("el") && conditions.length) return conditions.at(-1);
    else if (name === "endif") conditions.pop();
    return depth;
}

/**
 * Return each function of a C file, with 0-based lines:
 * { openLine, closeLine, count }, where count is the lines between the braces.
 */
function findFunctions(text) {
    const functions = [];
    const conditions = []; // brace depth at each open #if
    let depth = 0;
    let previous = ""; // last piece of code seen outside any brace
    let openLine = null;

    for (const { kind, value, line } of readCode(text)) {
        if (kind === "directive") {
            depth = followDirective(value, depth, conditions);
        } else if (value === "{") {
            if (depth === 0 && previous === ")") openLine = line;
            depth++;
        } else if (value === "}") {
            depth = Math.max(0, depth - 1);
            if (depth > 0) continue;
            if (openLine !== null) functions.push({ openLine, closeLine: line, count: Math.max(0, line - openLine - 1) });
            openLine = null;
            previous = value;
        } else if (depth === 0) {
            previous = value;
        }
    }
    return functions;
}

/** Describe a line count against the limit of the norm, as a "number", a "bar" or a "text". */
function describe(count, style) {
    const level = count > LIMIT ? "over" : count > NEAR ? "near" : "ok";
    const total = `${count}/${LIMIT}`;
    const over = count > LIMIT ? `${count - LIMIT} over` : "";
    if (style === "text") return { level, text: `${total} lines${over && `, ${over}`}` };

    const number = total + (over && `  ${over}`);
    if (style !== "bar") return { level, text: number };
    const filled = Math.min(BAR_CELLS, Math.floor(count / LIMIT * BAR_CELLS));
    return { level, text: `${"▰".repeat(filled)}${"▱".repeat(BAR_CELLS - filled)} ${number}` };
}

module.exports = { findFunctions, describe };
