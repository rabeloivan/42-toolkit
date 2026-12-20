# 42 Toolkit

One VS Code extension for the tools 42 students use every day. It starts with a theme,
**42 Dark Blue**; the header, the line counter and the linters are [planned](#roadmap).

![42 Dark Blue on a C file: blue keywords, purple functions, orange parameters](assets/42-dark-blue.png)

> Unofficial, not affiliated with 42 or Microsoft. Made by a 42 student, for 42 students.

## Install

1. Download the `.vsix` file from the
   [latest release](https://github.com/rabeloivan/42-toolkit/releases/latest).
2. In VS Code, open the Command Palette (`Cmd+Shift+P` on macOS, `Ctrl+Shift+P` on Linux)
   and run **Extensions: Install from VSIX...**.
3. Run **Preferences: Color Theme** and choose **42 Dark Blue**.

To update, install the `.vsix` file of the newer release the same way. It needs VS Code
1.90 or newer.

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
- [ ] **42 header:** insert the header and keep it up to date
- [ ] **Line counter:** show how many lines each C function has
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
