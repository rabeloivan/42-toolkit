# 42 Toolkit

A VS Code extension for 42 students. It currently includes one theme, **42 Dark Blue**:
near-black backgrounds, blue keywords, purple functions and orange parameters.

The theme is a standalone copy of **Dark 2026** as shipped in VS Code 1.149, the only
stable release line where its keywords were blue. VS Code updates do not change it.

Made by a 42 student, for 42 students.

> 42 Toolkit is an unofficial extension, not affiliated with 42 or Microsoft.

![42 Dark Blue on a C file: blue keywords, purple functions, orange parameters](assets/42-dark-blue.png)

## Table of Contents

1. [Why](#why)
2. [Install](#install)
3. [Usage](#usage)
4. [What's Included](#whats-included)
5. [FAQ](#faq)
6. [Update and Uninstall](#update-and-uninstall)
7. [Acknowledgments](#acknowledgments)

## Why

VS Code 1.149 turned the keywords of Dark 2026 blue, and 1.150 turned them red again.
If you liked the blue version, there was no setting to keep it. 42 Dark Blue does.

## Install

You need VS Code 1.90 or newer, its `code` command in your terminal, and Node.js to
build the package.

```bash
git clone https://github.com/rabeloivan/42-toolkit.git ~/42-toolkit
cd ~/42-toolkit
npx @vscode/vsce package
code --install-extension 42-toolkit-0.1.3.vsix
```

## Usage

1. Open the Command Palette (`Cmd+Shift+P` on macOS, `Ctrl+Shift+P` on Linux).
2. Run **Preferences: Color Theme**.
3. Choose **42 Dark Blue**.

## What's Included

| Feature | Good to know |
| --- | --- |
| 42 Dark Blue | Dark theme for every language VS Code highlights |

The main colors of 42 Dark Blue in C and C++:

| Element | Color |
| --- | --- |
| Keywords, built-in types, preprocessor directives | `#569CD6` |
| Functions | `#D2A8FF` |
| Parameters | `#FFA657` |
| Your own types (C++ mode, `.h` files included) | `#4EC9B0` |
| Strings and included headers | `#A5D6FF` |
| Numbers | `#B5CEA8` |
| Comments | `#8B949E` |
| Editor background | `#121314` |

## FAQ

<details>
<summary><b>My <code>.c</code> and <code>.h</code> files do not have the same colors.</b></summary>

VS Code opens `.h` files as C++ by default, and its C++ highlighter recognizes more
elements than the C one. To treat them as C, add
`"files.associations": { "*.h": "c" }` to your settings.

</details>

<details>
<summary><b>Some colors differ from the screenshot.</b></summary>

A language extension, such as Microsoft's C/C++, can recolor code on top of the theme.
To use only the theme's syntax rules, set `"editor.semanticHighlighting.enabled": false`.

</details>

<details>
<summary><b>Will a VS Code update change the theme?</b></summary>

No color the theme defines will change. Interface elements added by future versions of
VS Code use VS Code's own default colors.

</details>

## Update and Uninstall

Update:

```bash
cd ~/42-toolkit && git pull && npx @vscode/vsce package
```

Then install the new `.vsix` file as above.

Uninstall: run `code --uninstall-extension ivanrabelo.42-toolkit` and delete `~/42-toolkit`.

## Acknowledgments

The theme files come from [Visual Studio Code](https://github.com/microsoft/vscode) by
Microsoft, MIT license, at commit
[`fd90a6d`](https://github.com/microsoft/vscode/tree/fd90a6deb021003d28f232fd2199a70348aa3d28/extensions/theme-defaults/themes)
(version 1.149.0). Only the theme's name was changed.

## License

MIT. See [LICENSE](LICENSE).
