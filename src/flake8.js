const ERROR = /^(\d+):(\d+):(\w+):(.*)$/;

function buildArgs({ file, args = [] }) {
    const format = "--format=%(row)d:%(col)d:%(code)s:%(text)s";
    return [...args, format, "--no-show-source", `--stdin-display-name=${file}`, "-"];
}

function parse(output, { status }) {
    const errors = output.split(/\r?\n/).map((line) => ERROR.exec(line)).filter(Boolean).map(([, line, column, name, text]) => (
        { name, text, notice: false, line: Math.max(1, Number(line)), column: Math.max(1, Number(column)), length: 0 }
    ));
    if (status !== 0 && !errors.length) return null;
    return { complete: !errors.some(({ name }) => name === "E999" || name === "E902"), errors };
}

module.exports = {
    name: "flake8",
    files: /\.py$/,
    guide: "https://flake8.pycqa.org/en/latest/#installation",
    tab: 1,
    readsInput: true,
    inProject: true,
    buildArgs,
    parse
};
