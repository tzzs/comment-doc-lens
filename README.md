<p align="center">
  <img src="assets/icon.png" alt="Comment Doc Lens icon" width="96" height="96">
</p>

<h1 align="center">Comment Doc Lens</h1>

<p align="center">
  Show definition comments and symbol documentation inline at reference sites as VS Code inlay hints.
</p>

<p align="center">
  <a href="README_CN.md">简体中文</a> | English
</p>

<p align="center">
  <a href="https://github.com/tzzs/comment-doc-lens">
    <img alt="GitHub Repository" src="https://img.shields.io/badge/GitHub-Repository-181717?logo=github">
  </a>
  <a href="https://github.com/tzzs/comment-doc-lens/issues">
    <img alt="Report Issue" src="https://img.shields.io/badge/Report-Issue-0969da?logo=github">
  </a>
</p>

<p align="center">
  <img src="assets/social-preview.png" alt="Comment Doc Lens preview showing inline symbol documentation in VS Code">
</p>

## Demo

| Before | After |
| --- | --- |
| <img src="assets/demo-before.png" alt="VS Code editor before enabling Comment Doc Lens"> | <img src="assets/demo-after.png" alt="VS Code editor after enabling Comment Doc Lens inline documentation hints"> |

## Why

Comment Doc Lens keeps useful documentation close to the code you are reading. When a referenced symbol has a doc comment, JSDoc, docstring, Javadoc, PHPDoc, or language-service hover documentation, the extension renders the first useful summary at the end of the reference line.

It is designed for reading and navigation, not for changing your source. Comment Doc Lens does not generate comments, rewrite files, highlight TODO tags, or index comment anchors.

## What It Shows

Comment Doc Lens scans visible identifiers, asks the active VS Code language service for hover and definition information, then renders concise documentation as an inlay hint.

It is useful for:

- Reading code that uses documented functions, constants, variables, methods, enum members, and object properties.
- Surfacing documentation from definitions without jumping away from the current file.
- Keeping inline hints short, display-only, and easy to ignore when you do not need them.
- Checking whether the current language service can provide useful documentation.

Hints are rendered at the end of the source line so they do not split expressions in the middle of a statement. By default, all summaries on a line share 120 characters, excluding the `// ` prefix.

## Language Support

| Level | Languages | What to expect |
| --- | --- | --- |
| Stable / Recommended | Go, TypeScript, JavaScript, TSX, JSX, Python, Java, Rust, PHP | Recommended for everyday use. Covered by adapter tests, representative fixtures, docs, and fallback behavior where applicable. |
| Experimental | C#, Ruby, Kotlin, Swift, C, C++ | Usable, but may depend more on installed language extensions, project indexing, and ongoing real-language-service validation. |

Install the recommended language extensions for non-built-in languages. Go works best with the official Go extension and `gopls`; Python works best with Python plus Pylance; Rust works best with rust-analyzer.

See the [language support matrix](docs/language-support.md) for support levels, documentation source capabilities, recommended dependencies, fallback strategies, and validation status.

## Commands

| Command | Purpose |
| --- | --- |
| `Comment Doc Lens: Toggle` | Enable or disable inline documentation hints. |
| `Comment Doc Lens: Refresh` | Clear cached lookup results and refresh hints. |
| `Comment Doc Lens: Show Language Status` | Inspect whether the current file's language service is ready, degraded, missing dependencies, or unknown. |
| `Comment Doc Lens: Diagnose Workspace` | Scan representative workspace files and write a language-service health report. |
| `Comment Doc Lens: Copy Diagnostics for Issue` | Copy recent diagnostic events as Markdown for a GitHub issue. |
| `Comment Doc Lens: Explain Hidden Hint` | Explain why the current line does not show an inline documentation hint. |
| `Comment Doc Lens: Open Sample Gallery` | Open representative inline documentation examples. |

Keyboard shortcut: `Ctrl+Alt+D` (`Cmd+Alt+D` on macOS) toggles Comment Doc Lens while the editor has focus. On Windows/Linux layouts where `Ctrl+Alt` acts as AltGr, the shortcut may interfere with special-character input; rebind or remove it in Keyboard Shortcuts if that happens.

## Platform Support

Comment Doc Lens runs on desktop VS Code. The package declares a `browser` entry and `extensionKind: ["workspace"]`, so it meets the loading conditions for web hosts such as `vscode.dev`; however, web scenarios are not verified yet — inlay hints currently register for `file` scheme documents only, so treat vscode.dev support as pending validation rather than an advertised capability.

## Language Service Status

Run `Comment Doc Lens: Show Language Status` from the command palette to inspect the active file. The status check verifies recommended extensions, hover output, definition output, and whether the adapter has source-comment fallback support.

- `ready`: the language service can provide useful documentation.
- `missingDependency`: a recommended extension is not installed or enabled.
- `degraded`: the language service is present, but hover or definition output is not currently useful enough.
- `unknown`: Comment Doc Lens cannot determine the current language-service state.

For `missingDependency`, install or enable the listed recommended extension. For `degraded`, put the cursor on a documented symbol and ensure the project has finished indexing.

`sourceFallback=true` means the adapter can try to recover nearby source comments when hover output is missing. It does not replace the recommended language extension: a status such as `missingDependency` with `sourceFallback=true` is expected when Java, C#, or another external language service is not installed. For real projects, install the listed extension and toolchain; for manual same-file fixtures, make sure you are on a call-site line, refresh Comment Doc Lens, and use the latest installed VSIX.

Before reporting a missing hint, run `Comment Doc Lens: Show Language Status`, `Comment Doc Lens: Explain Hidden Hint`, and `Comment Doc Lens: Copy Diagnostics for Issue`. The missing-hint issue template asks for these outputs so maintainers can distinguish configuration, language-service, fallback, and timeout problems without collecting source code.

## Settings

| Setting | Purpose |
| --- | --- |
| `commentDocLens.enabled` | Enable Comment Doc Lens. |
| `commentDocLens.languages` | Registered adapter languages where Comment Doc Lens runs. |
| `commentDocLens.languageOverrides` | Enable or disable Comment Doc Lens per language. |
| `commentDocLens.maxHintsPerRequest` | Limit hints produced for one inlay-hint request. |
| `commentDocLens.maxHintsPerLine` | Limit same-line hints after candidate priority ranking. |
| `commentDocLens.maxLineLength` | Skip long generated or minified lines. |
| `commentDocLens.maxHintLength` | Shared character limit for one line of hints, including symbol names and separators. The prefix is excluded. |
| `commentDocLens.maxHintLines` | Maximum documentation lines considered for the inline summary. The first paragraph of the documentation is preferred. |
| `commentDocLens.minimumDocumentationWords` | Suppress very short low-signal summaries. |
| `commentDocLens.minIdentifierLength` | Ignore very short identifiers unless documentation has a definition location. |
| `commentDocLens.preferPropertyTail` | Prefer the final identifier in property chains such as `foo.bar.baz`. |
| `commentDocLens.dedupeLineHints` | Deduplicate repeated summaries on the same line. |
| `commentDocLens.resolveTimeoutMs` | Bound each documentation lookup. |
| `commentDocLens.maxCacheEntries` | Bound resolver cache growth. |
| `commentDocLens.hintPrefix` | Customize the displayed prefix before summaries. |
| `commentDocLens.enableHintInteractions` | Opt into inlay-hint tooltips and definition locations. |

Call targets and members take priority on crowded lines. For example, `formatState(Paid)` can show `// formatState: Formats the state for the order list. | Paid: Paid in full.`. Short summaries leave room for longer ones. An ellipsis marks a shortened summary and `+1` indicates one folded symbol.

With `commentDocLens.enableHintInteractions` enabled, hover over a symbol’s summary for full documentation or follow its own definition when available. Hover over `+N` to read the folded descriptions. Interactions are off by default.

## Known Limits

Comment Doc Lens only runs for `file` documents in registered adapter languages enabled by configuration. Coverage and wording depend on each language service's hover and definition providers.

When hover has no usable documentation, adapters with source fallback can read leading source comments near the definition. Timeout handling prevents stale hints from being displayed, but VS Code command calls already in flight cannot be forcibly cancelled by the extension.

## Development

```bash
npm install
npm run compile
npm test
```

Before publishing, run:

```bash
npm run compile
npm test
npm run package
```

Run `npm run test:integration` when a VS Code/Electron host is available. Set `VSCODE_EXECUTABLE_PATH` to use an installed executable. Run `COMMENT_DOC_LENS_BENCHMARK=1 npm run test:integration` separately to measure TypeScript requests after language service warm-up. It reports the median and p95 for 15 cold provider calls, 500 identical warm calls, and 50 warm editor commands. The command includes host round trips. Neither timing includes screen painting.

## Links

- [Language support matrix](docs/language-support.md)
- [Sample gallery](docs/sample-gallery.md)
- [Inline docs without generating comments](docs/articles/inline-docs-without-generating-comments.md)
- [Maintenance metrics](docs/maintenance-metrics.md)
- [Release quality checklist](docs/release-quality-checklist.md)
- [Changelog](CHANGELOG.md)
- [MIT License](LICENSE)
