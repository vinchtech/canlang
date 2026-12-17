# Canlang for VS Code and Cursor

Edit `.can` files with syntax highlighting, language tools, and Can file icons. The extension supports VS Code 1.91 or newer and compatible editors such as Cursor.

## Features

- **Syntax highlighting** for Given / When / Then, declarations, types, operations, pages, examples, and localization. `##` comments and `#` descriptions have distinct highlighting.
- **Diagnostics** in the editor and Problems panel as you edit.
- **Completion and hover information** with typed member suggestions after `.`, type-position filtering and callable signatures. Suggestions stay out of strings, comments and descriptions.
- **Navigation and refactoring** through Go to Definition, Find All References, and Rename Symbol.
- **Document formatting, Outline, folding and selection expansion** using the parsed Can structure.
- **Semantic classifications and quick fixes** supplied by the Can language server.
- **Can file icons** with light and dark variants, plus one-space indentation, `##` comment toggling, bracket matching, and automatic closing of brackets and double quotes.

Your TextMate syntax colors and font styles remain authoritative after semantic
analysis, including section markers, structural headers, descriptions, UI words,
and localization. The editor exposes Can-specific semantic types (`canClass`,
`canProperty`, `canKeyword`, etc.) and modifiers (`canDeclaration`,
`canReadonly`, etc.) without inherited theme styles or fallback scopes. You can
opt into semantic styling explicitly with `editor.semanticTokenColorCustomizations`
(for example, `"canProperty:can": "#9CDCFE"`). The LSP wire legend stays standard.

The **Can** status item shows whether the active file's language server is
starting, ready, or unavailable. Click it to view output, restart the server,
or open the server path setting. Requests made during startup wait for the
handshake; unanswered requests stop after ten seconds.

Restricted workspaces retain syntax highlighting and basic editing. Language
tools start when the workspace is trusted; a workspace-selected executable is
never launched in restricted mode.

Syntax highlighting, icons, and indentation work without the compiler. Diagnostics and the other language tools require the `can` compiler, installed separately.

For local workspace folders, the language server discovers `.can` sources in that
folder and resolves imports across the project, including files you have not
opened. Diagnostics for related imported files also appear in Problems before
you open them. Completion, hover, navigation, references, and rename use that
project analysis. Unsaved open documents take precedence over disk sources;
file creation, changes, and deletion refresh the discovered project. Formatting
and Outline operate on the current document.

Each local workspace folder has a separate server and producer catalog. Symbols
and imports do not cross workspace-folder boundaries. Untitled documents use the
first local folder when available; files outside a local folder and remote
resources retain document-only analysis. Remote filesystem discovery is not
supported.

Rename first opens affected local files through the editor and synchronizes their
current versions. It refuses unsupported, colliding, or stale edits across the
whole rename; accepted edits use the editor's normal workspace-edit behavior.

Each server loads its producer catalog at startup: `CAN_CATALOG`, then
`./can-catalog.json`, then `./packages/values/dist/catalog.json`, relative to its
local folder. Configure `can.serverPath` per folder when needed. After changing a
catalog, run **Can: Restart Language Server**. Catalog file changes do not reload
it automatically. Adding or removing workspace folders updates document routing
and their servers; unchanged roots keep their existing catalog. With no local
folder, a document-only server inherits the editor process's working directory.

## Install

1. Get the extension's `.vsix` file. The [release workflow](https://github.com/vinchtech/canlang/actions/workflows/release.yml) produces an `editor-bundle` artifact containing `canlang-vscode.vsix`; download and extract it from a successful run. If you already have a locally built VSIX, use that file.
2. Open the Extensions view in VS Code or Cursor, open its **…** menu, and choose **Install from VSIX…**. Select the file.
3. Run **Developer: Reload Window** from the Command Palette, then open a `.can` file.

You can also install from a terminal:

```sh
# VS Code
code --install-extension canlang-vscode.vsix

# Cursor
cursor --install-extension canlang-vscode.vsix
```

Use the path to your downloaded file if it has a different name or location. To update, install the newer VSIX and reload the window.

If you only want syntax highlighting, use a package whose name ends in `-syntax.vsix`, when available. That variant includes highlighting, icons, and indentation, and does not start a language server or provide its settings and restart command.

## Set up language tools

Install the `can` compiler using the [installation guide](https://github.com/vinchtech/canlang/blob/main/docs/install.md). The extension looks for `can` on your editor's `PATH` and starts the language server when you open a `.can` file.

If the compiler is installed elsewhere, set **Can: Server Path** in Settings to the full path of the executable. For example, in `settings.json`:

```json
{
  "can.serverPath": "/absolute/path/to/can"
}
```

Point this setting at the executable itself; the extension adds the `lsp` argument. After setup, open a `.can` file, hover over a symbol, or use your editor's completion and navigation commands. Available quick fixes appear through the editor's lightbulb menu.

## Settings

| Setting | Default | Purpose |
| --- | --- | --- |
| `can.serverPath` | `can` | Compiler executable to use for language tools. |
| `can.traceServer` | `false` | Log language-server traffic to the **Can** output channel for troubleshooting. |

Changing either setting restarts the language server. You can also run **Can: Restart Language Server** from the Command Palette.

## Troubleshooting

**Highlighting or language tools are missing.** Check the language mode in the status bar: it should be **Canlang**. Ensure the extension is enabled and reload the window after installing an update. If you have the older `can-lang.can-lang` extension installed, uninstall it to avoid conflicts.

**The language server cannot start or has stopped.** Check that `can --version` works and that `can.serverPath` points to the correct executable. If your terminal finds `can` but the editor cannot, set its full path explicitly. Open the Output panel and select **Can** for details, then run **Can: Restart Language Server**. A syntax-only package provides no diagnostics or language tools.

**Colors or icons differ from the examples you have seen.** Highlighting follows your editor theme. File-icon themes can override the Can icon; the built-in Seti theme displays it.

The extension follows the current Canlang draft syntax. Highlighting alone does not check a program; compiler diagnostics provide validation. See the [language grammar](https://github.com/vinchtech/canlang/blob/main/docs/specification/GRAMMAR.md) and [example applications](https://github.com/vinchtech/canlang/tree/main/examples) for source examples.
