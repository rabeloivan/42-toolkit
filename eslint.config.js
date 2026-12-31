const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
    js.configs.recommended,
    {
        languageOptions: { ecmaVersion: 2023, sourceType: "commonjs", globals: globals.node },
        linterOptions: { reportUnusedDisableDirectives: "error" },
        rules: {
            "eqeqeq": "error",
            "no-shadow": "error",
            "no-var": "error",
            "prefer-const": "error",
            "max-depth": ["error", 4],
            "max-params": ["error", 5]
        }
    },
    {
        files: ["src/**/*.js"],
        rules: { "max-lines-per-function": ["error", 100] }
    }
];
