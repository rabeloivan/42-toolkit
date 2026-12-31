# 42 Toolkit

A VS Code extension for 42 students, with the tools they use every day in one place:

- **[Norminette, flake8 and mypy](#norminette-flake8-and-mypy):** errors in your code when you save, or as you type.
- **[Line counter](#line-counter):** how many lines each C function has.
- **[42 header](#42-header):** inserted with a shortcut and updated on save.
- **[Themes](#themes):** 42 Dark Blue, which keeps keywords blue, and Gruvbox, dark and light.

> Unofficial, not affiliated with 42 or Microsoft.

![A C file with the 42 header, a line count after each function, and the norm errors in red with their messages](assets/norminette.png)

## Install

1. In VS Code, open the Extensions view (`Cmd+Shift+X` on macOS, `Ctrl+Shift+X` on Linux).
2. Search for **42 Toolkit** and click **Install**, or start from its
   [Marketplace page](https://marketplace.visualstudio.com/items?itemName=ivanrabelo.42-toolkit).
3. Set your login and email for the [header](#42-header).

It needs VS Code 1.90 or newer. To change any setting below, open the VS Code settings and search
for `42 Toolkit`.

<details>
<summary><b>Can I install it from the terminal?</b></summary>

Yes, if the `code` command is available:

```bash
code --install-extension ivanrabelo.42-toolkit
```

</details>

<details>
<summary><b>Can I install it without the Marketplace?</b></summary>

Yes. Download the `.vsix` file from the
[latest release](https://github.com/rabeloivan/42-toolkit/releases/latest), open the Command Palette
and run **Extensions: Install from VSIX...**. A copy installed this way does not update by itself.

</details>

## Norminette, flake8 and mypy

When you open or save a file, lines with errors turn red and show the message. norminette
checks `.c` and `.h` files, as in the image at the top. flake8 and mypy check `.py` files, together:

![A Python file with flake8 and mypy errors: each line is red, with the messages next to the code](assets/flake8-mypy.png)

Hover the code to see which tool reported the error. Blue lines have only a notice, which is not
an error.

To see the errors while you type, set `run` to `onType`: they update half a second after you stop
typing, even before you save. New errors on the line you are writing wait until you move to another
line or save. While the code is incomplete, such as with a parenthesis still open, the last errors
stay.

**Which one is used?** The one you already have: first the `.venv` or `venv` of the file's folder
or of the folders above it, then the command in your terminal, then `uvx`. If there is none, a
warning shows how to install it.

Each tool has its own settings, such as `42-toolkit.norminette.run` or `42-toolkit.mypy.args`:

| Setting | Values |
| --- | --- |
| `enabled` | `true` (default) or `false` |
| `run` | `onSave` (default) or `onType` |
| `display` | `line` (default): red line. `underline`: underlines the exact place and lists the errors in the **Problems** panel |
| `inlineMessages` | `true` (default): messages next to the line. `false`: only on hover |
| `path` | The program to use, such as `~/42/env/bin/norminette`, if it is not found by itself |
| `args` | Extra options, for flake8 and mypy only |

<details>
<summary><b>How do flake8 and mypy choose their options?</b></summary>

They follow the configuration files of your project, such as `setup.cfg` or `mypy.ini`. By default,
mypy also gets `--disallow-untyped-defs`, so functions without type hints are errors. To change
that, set `42-toolkit.mypy.args`, for example to `["--strict"]` or `[]`.

</details>

<details>
<summary><b>mypy does not find a library I installed.</b></summary>

Install mypy in the same environment as the library.

</details>

<details>
<summary><b>It says a tool could not check the code.</b></summary>

It may be too old: norminette must support `--format json`, and mypy `--output json`. Update it.

</details>

<details>
<summary><b>The same error appears twice.</b></summary>

Another extension runs the same tool. Disable one of them.

</details>

## Line Counter

Each function in `.c` and `.h` files shows its number of lines, counted as norminette does: gray up
to 20, yellow up to 25 and red above the limit.

![Four C functions with their line counts in gray, yellow and red](assets/line-counter.png)

| Setting | Values |
| --- | --- |
| `42-toolkit.lineCounter.enabled` | `true` (default) or `false` |
| `42-toolkit.lineCounter.style` | `number` (default): `16/25`. `bar`, as in the image: `▰▰▰▰▰▰▱▱▱▱ 16/25`. `text`: `16/25 lines` |
| `42-toolkit.lineCounter.position` | `closingBrace` (default) or `openingBrace` |

## 42 Header

Press `Cmd+Alt+H` on macOS or `Ctrl+Alt+H` on Linux, or run **42 Toolkit: Insert 42 Header**. When
you save a changed file, its header is updated. It works in C, C++, Python, Makefiles, shell scripts and
other common languages.

Set your login and email in your settings:

```json
{
  "42-toolkit.header.username": "login",
  "42-toolkit.header.email": "login@student.42.fr"
}
```

If they are empty, the settings of the [42 Header](https://github.com/kube/vscode-42header)
extension are used, then `$USER` and `<login>@student.42.fr`. If you have that extension, uninstall it: while it is installed,
it handles the updates on save.

In Python files the header has 79 columns instead of 80, so flake8 accepts it.

## Themes

Run **Preferences: Color Theme** and choose one:

| Theme | What it is |
| --- | --- |
| **42 Dark Blue** | The Dark 2026 theme of VS Code 1.149, with blue keywords; later versions turned them red |
| **Gruvbox Dark**, **Gruvbox Light** | The warm, retro colors of [Gruvbox](https://github.com/morhetz/gruvbox); each also comes as **Hard**, with more contrast, and **Soft**, with less |

The line counter and the lines with errors follow the colors of each one.

<details>
<summary><b>The colors differ between <code>.c</code> and <code>.h</code> files.</b></summary>

VS Code opens `.h` files as C++. To treat them as C, add `"files.associations": { "*.h": "c" }` to
your settings.

</details>

<details>
<summary><b>Another extension changes the colors of the theme.</b></summary>

Set `"editor.semanticHighlighting.enabled": false` to use only the colors of the theme.

</details>

<details>
<summary><b>Can I change the colors of the errors and of the line counter?</b></summary>

Yes, in `workbench.colorCustomizations`: `toolkit42.norminette.errorLine` and `.noticeLine`, for the
three tools, and `toolkit42.lineCounter.ok`, `.near` and `.over`.

</details>

## Limits

- It does not install norminette, flake8 or mypy: it uses the ones you have. If only `uvx` is there, `uvx` downloads them
  to its own cache.
- It is tested on macOS and Linux only.
- In a folder you do not trust, VS Code turns it off, because it runs the tools and reads the settings it finds in your
  project.
- The line counter does not cover C++ files, where the 25-line limit does not apply.
- On Linux, norminette cannot check a file larger than 128 KB: you see a warning instead.
- With `display` set to `underline`, flake8 and mypy errors can be underlined a few characters off when there are accents
  before them on the line.

## Update and Uninstall

VS Code updates it by itself. To remove it, find **42 Toolkit** in the Extensions view and click **Uninstall**, or run:

```bash
code --uninstall-extension ivanrabelo.42-toolkit
```

## Roadmap

- **Setup check:** see what is missing to work in C and Python, from the compiler to the linters and
  the VS Code extensions, and how to install it.
- **More themes.**

## Development

It is plain JavaScript, with no build step. The extension has no dependencies: `npm install` only brings ESLint, which
checks the code. From a clone of the repository, run the checks, then open VS Code with your copy of the extension:

```bash
npm install
npm run lint
npm test
code --extensionDevelopmentPath="$PWD"
```

The logic that does not need VS Code is in its own files in [`src/`](src), such as `linter.js` and `header.js`, and is
tested in [`test/`](test). `extension.js`, `toolSettings.js` and the files ending in
`View.js` connect it to the editor.

## Help

Found a bug? [Open an issue](https://github.com/rabeloivan/42-toolkit/issues/new).

## Acknowledgments

- **42 Dark Blue:** its files come from
  [Visual Studio Code 1.149.0](https://github.com/microsoft/vscode/tree/fd90a6deb021003d28f232fd2199a70348aa3d28/extensions/theme-defaults/themes)
  by Microsoft, MIT license. Only the theme's name was changed.
- **Gruvbox:** the themes come from the [VS Code version](https://github.com/jdinhify/vscode-theme-gruvbox) 1.29.2 by JD,
  MIT license, with a shorter name, clearer inline messages and the colors of this extension. The palette is by Pavel
  Pertsev (morhetz).
- **42 header:** it follows 42's own [vim plugin](https://github.com/42paris/42header). Its shortcut and languages follow
  [42 Header](https://github.com/kube/vscode-42header) by kube, MIT license.

## License

MIT. See [LICENSE](LICENSE).
