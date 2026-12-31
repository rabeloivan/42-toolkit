// The tools that check the code, and the settings of each one.

const vscode = require("vscode");

const TOOLS = [require("./norminette"), require("./flake8"), require("./mypy")];

const getTools = ({ uri, fileName }) => TOOLS.filter(({ files }) => uri.scheme === "file" && files.test(fileName));
const getSection = (tool) => `42-toolkit.${tool.name}`;
const getConfig = (tool, document) => vscode.workspace.getConfiguration(getSection(tool), document.uri);

module.exports = { TOOLS, getTools, getSection, getConfig };
