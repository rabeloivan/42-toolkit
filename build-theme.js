// Generates themes/ from the original files in historical-1.149/.
// Colors and rules are copied byte for byte; only the main theme's "name" changes.
// The "include" chain is kept so VS Code resolves it exactly as in the original.
const fs = require("fs");
const path = require("path");
const { parse } = require("jsonc-parser");

const source = path.join(__dirname, "historical-1.149");
const output = path.join(__dirname, "themes");
const files = {
    "2026-dark.json": "42-dark-blue-color-theme.json",
    "dark_modern.json": "dark_modern.json",
    "dark_plus.json": "dark_plus.json",
    "dark_vs.json": "dark_vs.json"
};

for (const [from, to] of Object.entries(files)) {
    let text = fs.readFileSync(path.join(source, from), "utf8");

    if (from === "2026-dark.json") {
        const renamed = text.replace(/("name":\s*)"[^"]*"/, '$1"42 Dark Blue"');
        if (renamed === text) throw new Error(`"name" not found in ${from}`);
        text = renamed;
    }

    const errors = [];
    const theme = parse(text, errors, { allowTrailingComma: true });
    if (errors.length) throw new Error(`Invalid JSONC: ${from}`);
    if (theme.include && !Object.values(files).includes(path.basename(theme.include))) {
        throw new Error(`Missing dependency: ${theme.include}`);
    }

    fs.writeFileSync(path.join(output, to), text);
    console.log(`${from} -> themes/${to}`);
}
