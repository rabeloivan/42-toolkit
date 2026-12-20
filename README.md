# 42 Toolkit

One VS Code extension for the tools 42 students use every day. It has the **42 header**,
a **line counter** for C functions and a theme, **42 Dark Blue**; the linters are
[planned](#roadmap).

![42 Dark Blue on a C file: blue keywords, purple functions, orange parameters](assets/42-dark-blue.png)

> Unofficial, not affiliated with 42 or Microsoft. Made by a 42 student, for 42 students.

## Install

1. Download the `.vsix` file from the
   [latest release](https://github.com/rabeloivan/42-toolkit/releases/latest).
2. In VS Code, open the Command Palette (`Cmd+Shift+P` on macOS, `Ctrl+Shift+P` on Linux)
   and run **Extensions: Install from VSIX...**.
3. Set your login and email for the [header](#42-header).
4. Run **Preferences: Color Theme** and choose **42 Dark Blue**.

To update, install the `.vsix` file of the newer release the same way. It needs VS Code
1.90 or newer.

## 42 Header

Press `Cmd+Alt+H` on macOS or `Ctrl+Alt+H` on Linux to insert the standard 42 header, or run
**42 Toolkit: Insert 42 Header**. When you save a changed file that has one, its file name,
author and `Updated` line are refreshed; the `Created` line stays.

Set your login and email in your settings:

```json
{
  "42-toolkit.header.username": "login",
  "42-toolkit.header.email": "login@student.42.fr"
}
```

If they are empty, the settings of the
[42 Header](https://github.com/kube/vscode-42header) extension are used, then `$USER` and
`<login>@student.42.fr`.

In Python files the header is 79 columns wide, so flake8 accepts it. If the 42 Header
extension is also installed, it keeps handling updates on save: uninstall it to use this one.

## Line Counter

Each function in `.c` and `.h` files shows its number of lines against the limit of 25,
counted as norminette does. Choose how it looks and where it goes; every combination works:

| `42-toolkit.lineCounter.style` | What you see |
| --- | --- |
| `number` (default) | `16/25` |
| `bar` | `▰▰▰▰▰▰▱▱▱▱ 16/25` |
| `text` | `16/25 lines` |

| `42-toolkit.lineCounter.position` | Where |
| --- | --- |
| `openingBrace` (default) | Next to the `{` |
| `closingBrace` | Next to the `}` |
| `above` | On its own line above the function |
| `below` | On its own line below the function |

Next to a brace, the count is gray up to 20 lines, yellow up to 25 and red after that. VS Code
draws lines of their own in gray only, so above 25 they show a warning icon instead. To hide
the counter, set `42-toolkit.lineCounter.enabled` to `false`.

## 42 Dark Blue

VS Code 1.149 turned the keywords of its Dark 2026 theme blue, and 1.150 turned them red
again. 42 Dark Blue is a standalone copy of the blue version, so VS Code updates do not
change its colors.

| Element in C and C++ | Color |
| --- | --- |
| Keywords, built-in types, preprocessor directives | `#569CD6` |
| Functions | `#D2A8FF` |
| Parameters | `#FFA657` |
| Your own types (C++ mode, `.h` files included) | `#4EC9B0` |
| Strings and included headers | `#A5D6FF` |
| Numbers | `#B5CEA8` |
| Comments | `#8B949E` |
| Editor background | `#121314` |

**Colors differ between `.c` and `.h` files?** VS Code opens `.h` files as C++, which
highlights more elements. Add `"files.associations": { "*.h": "c" }` to your settings to
treat them as C.

**Colors differ from the screenshot?** A language extension, such as Microsoft's C/C++, can
recolor code on top of the theme. Set `"editor.semanticHighlighting.enabled": false` to use
only the theme's syntax rules.

## Roadmap

Checked items are available; the others are planned, in no fixed order:

- [x] **Theme:** 42 Dark Blue
- [x] **42 header:** insert the header and keep it up to date
- [x] **Line counter:** show how many lines each C function has
- [ ] **Norminette:** show norm errors in the editor
- [ ] **flake8 and mypy:** show their errors for the Python projects
- [ ] **More themes**

Missing something you use at 42?
[Open an issue](https://github.com/rabeloivan/42-toolkit/issues/new).

## Build From Source

With Node.js installed:

```bash
git clone https://github.com/rabeloivan/42-toolkit.git
cd 42-toolkit
npx @vscode/vsce package
```

## License

MIT, see [LICENSE](LICENSE). The theme files come from
[Visual Studio Code 1.149.0](https://github.com/microsoft/vscode/tree/fd90a6deb021003d28f232fd2199a70348aa3d28/extensions/theme-defaults/themes)
by Microsoft, also MIT; only the theme's name was changed.

The header follows 42's own [vim plugin](https://github.com/42paris/42header), and its
shortcut and languages follow [42 Header](https://github.com/kube/vscode-42header) by kube.
