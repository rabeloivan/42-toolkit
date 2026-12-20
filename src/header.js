// The standard 42 header, as plain text. Nothing here depends on VS Code.

const MARGIN = 5;
const LOGO = [
    "        :::      ::::::::",
    "      :+:      :+:    :+:",
    "    +:+ +:+         +:+  ",
    "  +#+  +:+       +#+     ",
    "+#+#+#+#+#+   +#+        ",
    "     #+#    #+#          ",
    "    ###   ########.fr    "
];

const slashes = ["/*", "*/"];
const hashes = ["#", "#"];
const semicolons = [";;", ";;"];
const parens = ["(*", "*)"];
const dashes = ["--", "--"];
const percents = ["%%", "%%"];

const DELIMITERS = new Map(Object.entries({
    c: slashes,
    coffeescript: hashes,
    cpp: slashes,
    css: slashes,
    dockerfile: hashes,
    fsharp: parens,
    go: slashes,
    groovy: slashes,
    haskell: dashes,
    ini: semicolons,
    jade: slashes,
    java: slashes,
    javascript: slashes,
    javascriptreact: slashes,
    latex: percents,
    less: slashes,
    lua: dashes,
    makefile: hashes,
    "objective-c": slashes,
    ocaml: parens,
    perl: hashes,
    perl6: hashes,
    php: slashes,
    plaintext: hashes,
    powershell: hashes,
    python: hashes,
    r: hashes,
    ruby: hashes,
    rust: slashes,
    scss: slashes,
    shellscript: hashes,
    sql: hashes,
    swift: slashes,
    typescript: slashes,
    typescriptreact: slashes,
    xsl: slashes,
    yaml: hashes
}));

const supportsLanguage = (language) => DELIMITERS.has(language);

// flake8 rejects lines longer than 79 columns.
const widthFor = (language) => (language === "python" ? 79 : 80);

/** Return the 11 lines of the header. */
function renderHeader(language, info) {
    const [start, end] = DELIMITERS.get(language);
    const width = widthFor(language);
    const room = width - 2 * MARGIN;

    const border = `${start} ${"*".repeat(width - start.length - end.length - 2)} ${end}`;
    const line = (left = "", right = "") => {
        const text = left.slice(0, room - right.length).padEnd(room - right.length) + right;
        return start.padEnd(MARGIN) + text + end.padStart(MARGIN);
    };

    let author = `By: ${info.user} <${info.email}>`;
    if (author.length > room - LOGO[3].length) author = `By: ${info.email}`;

    return [
        border,
        line(),
        line("", LOGO[0]),
        line(info.filename, LOGO[1]),
        line("", LOGO[2]),
        line(author, LOGO[3]),
        line("", LOGO[4]),
        line(`Created: ${info.createdAt} by ${info.createdBy}`, LOGO[5]),
        line(`Updated: ${info.updatedAt} by ${info.user}`, LOGO[6]),
        line(),
        border
    ];
}

const BORDER = /^\S{1,2} \*{60,} \S{1,2}$/;
const DATE = String.raw`\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}`;
const CREATED = new RegExp(`^\\S{1,2} +Created: (${DATE}) by (\\S+)`);
const UPDATED = new RegExp(`^\\S{1,2} +Updated: ${DATE} by `);

/** Return the refreshed header of a file, or null when its first lines are not one. */
function updateHeader(lines, language, info) {
    if (lines.length < 11 || !BORDER.test(lines[0]) || !BORDER.test(lines[10])) return null;
    const created = CREATED.exec(lines[7]);
    if (!created || !UPDATED.test(lines[8])) return null;
    return renderHeader(language, { ...info, createdAt: created[1], createdBy: created[2] });
}

module.exports = { renderHeader, updateHeader, supportsLanguage };
