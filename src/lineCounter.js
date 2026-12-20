// Finds C functions and counts their lines as the norm does. Nothing here depends on VS Code.

const LIMIT = 25;
const NEAR = 20;
const BAR_CELLS = 10;

/**
 * Return each function of a C file, with 0-based lines:
 * { startLine, openLine, closeLine, count }, where count is the lines between the braces.
 */
function findFunctions(text) {
    const functions = [];
    const conditions = []; // brace depth at each open #if
    let depth = 0;
    let line = 0;
    let previous = ""; // last code character seen outside any brace
    let startLine = -1; // where the current top-level declaration starts
    let current = null;
    let lineHasCode = false;

    // Move to `end`, counting the lines crossed.
    const skipTo = (from, end) => {
        for (let i = from; i < end; i++) if (text[i] === "\n") line++;
        return end;
    };

    for (let i = 0; i < text.length;) {
        const char = text[i];

        if (char === "\n") {
            line++;
            lineHasCode = false;
            i++;
        } else if (/\s/.test(char)) {
            i++;
        } else if (text.startsWith("//", i)) {
            const end = text.indexOf("\n", i);
            i = end < 0 ? text.length : end;
        } else if (text.startsWith("/*", i)) {
            const end = text.indexOf("*/", i + 2);
            i = skipTo(i, end < 0 ? text.length : end + 2);
        } else if (char === "#" && !lineHasCode) {
            const directive = /^#(?:\\\r?\n|[^\n])*/.exec(text.slice(i))[0];
            const name = /^#\s*(\w*)/.exec(directive)[1];
            if (name.startsWith("if")) conditions.push(depth);
            else if (name.startsWith("el") && conditions.length) depth = conditions.at(-1);
            else if (name === "endif") conditions.pop();
            i = skipTo(i, i + directive.length);
        } else {
            lineHasCode = true;
            if (depth === 0 && startLine < 0) startLine = line;

            if (char === '"' || char === "'") {
                let end = i + 1;
                while (end < text.length && text[end] !== char && text[end] !== "\n") end += text[end] === "\\" ? 2 : 1;
                i = skipTo(i, Math.min(text[end] === char ? end + 1 : end, text.length));
                if (depth === 0) previous = char;
                continue;
            }

            if (char === "{") {
                if (depth === 0 && previous === ")") current = { startLine, openLine: line };
                depth++;
            } else if (char === "}") {
                depth = Math.max(0, depth - 1);
                if (depth === 0) {
                    if (current) {
                        const count = Math.max(0, line - current.openLine - 1);
                        functions.push({ ...current, closeLine: line, count });
                        startLine = -1;
                    }
                    current = null;
                    previous = char;
                }
            } else if (depth === 0) {
                previous = char;
                if (char === ";") startLine = -1;
            }
            i++;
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
