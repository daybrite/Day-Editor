<!-- Copyright © The Daybrite Project, SPDX-License-Identifier: MPL-2.0 -->
# Day Editor

A general-purpose Day sample for writing posts in Markdown, editing plain text and
working with source files. The bundled examples open immediately. Try navigating
the headings in *Blue Hour.md*, searching for `Station` in *tide.rs*, or changing
the palette and marking your own identifiers in Editor settings.

## Build

Use the Day CLI that matches the framework in Cargo.lock. The [Day installation
guide](https://daybrite.dev/docs/tutorials/first-app) describes the platform SDKs.
Run the following from the app directory after resolving the dependencies below.

```sh
day doctor
day launch -t macos-appkit
day launch -t web-dom
```

This development version needs the extension API in the local
`day-piece-document-editor` checkout. The registry lock still selects the
previous API. Use a separate working copy for development builds so the
release lock stays unchanged.

Day Editor needs a WebView with `WebChannel` support. To reproduce development CI
in a fresh checkout, run `day patch --main --check` before building. To work on the
pieces locally, use sibling checkouts of [day-piece-document-editor](https://github.com/daybrite/day-piece-document-editor)
and [day-piece-webview](https://github.com/daybrite/day-piece-webview). For local development
only, put these lines in the ignored file `.cargo/config.toml`.

```toml
[patch.crates-io]
day-piece-document-editor = { path = "../day-piece-document-editor" }
day-piece-webview = { path = "../day-piece-webview" }
```

A lock produced under either override is for development only. Before tagging,
resolve both pieces from crates.io in a clean checkout without overrides. Check
their registry sources and checksums, then verify `cargo metadata --locked --format-version 1`,
the tests and the walkthrough. Include the registry-only Cargo.lock with the app.

## Continuous integration

[CI](.github/workflows/ci.yml) tests pushes to `main` and pull requests against
Day main. Scheduled and manual runs test published dependencies by default.
Select `day-main` to test Day main on a manual branch run. Version tags and
release promotions require the unchanged crates.io lock and matching Day CLI.

The shared Day app workflow captures the five walkthrough screens in light and
dark themes on every target in Day.toml. The [Day gallery](https://daybrite.dev/gallery/)
uses the latest full release's screenshot archive and `gallery.json`.

## Editing

- **Documents** — Create, open several files, duplicate, save, save as, save all,
  revert to the saved buffer, close or reopen the last tab. Each tab keeps its own
  selection, scroll position and undo history. A dot shows unsaved changes.
  Closing a changed tab offers Save, Discard and Cancel. Recent desktop files
  stay in memory for the current session. The examples use Save As on first save.
- **Navigation** — Jump from the outline, find and replace literal text or regular
  expressions, match case or whole words, and jump to a line. The outline uses
  simple patterns for headings, common declarations and JSON keys. It scans up to
  6,000 lines and lists up to 100 entries.
- **Writing** — Plain text and Markdown request system spell checking by default.
  The system, browser and dictionaries determine availability. Right-click or
  long-press to use native suggestions. The spelling button toggles the request
  per language. Markdown actions insert heading, emphasis, code and link syntax.
  Focus mode hides the surrounding controls. Markdown is edited as source.
- **Code** — Choose a language from the status bar or search Extensions.
  Alt/Option-click adds cursors. The actions menu includes indentation, comments,
  region folding, line duplication and cursor commands.
- **Appearance** — Follow the system or select one of the installed palettes.
  Adjust the typeface, size, indentation, line numbers, and per-language wrapping.
  Set keyword and string colors per palette. Highlight names using a case-sensitive
  list separated by commas or spaces. Settings are local to the installation.

Use Command on Apple platforms and Control elsewhere. The common shortcuts
include N for New, O for Open, S for Save, Shift+S for Save As, F for Find,
L for Go to line, W for Close and Shift+T for Reopen. In Markdown, B, I and K
insert bold, italic and link syntax. Browsers and OS shortcuts may take precedence.
All actions are also available through on-screen controls.

## Files and recovery

Day registers alternate Open With handlers for text, Markdown, JSON and source
files. File contents are treated as untrusted text. The app accepts UTF-8 with
or without a BOM, up to 32 MiB per document. It rejects NULs and invalid UTF-8.
The status bar exposes the encoding and line endings. Mixed endings normalize
to one style on save. The sample deliberately limits file transfers and counts
words only below 400,000 UTF-16 units.

| Target | Behavior |
|---|---|
| macOS AppKit, macOS and Linux GTK/Qt, Windows WinUI | System file pickers. For subsequent saves the app checks the original bytes for changes and replaces the file from a sibling temporary file. Use Save As for conflicts or symlinks. |
| iOS UIKit, Android Material, Harmony ArkUI | Import and export through platform pickers. Save may require choosing a destination every time. |
| Web DOM | Browser file input and downloads. Saving requests a download. The app cannot verify that the browser wrote the file or overwrite the original in place. |

Recovery keeps a debounced local copy of changed text up to 256 KiB total,
including metadata. Reloaded drafts are detached from their original files.
Large drafts, recent keystrokes, interrupted transfers, system termination and
a failed preferences write can all prevent recovery. Save important work explicitly.
System quit and close interception depend on the window backend. The app does
not preserve special filesystem metadata such as extended attributes during
replacement. See [Privacy](PRIVACY.md).

## Language and theme extensions

Open **Editor settings → Extensions**. Filter by name, ID or file suffix.
Selecting a language applies it to the active tab. Selecting a theme updates
the workspace and the syntax colors. Try switching `tide.rs` between Solarized
Light, Monokai and Forest. Use the regular settings to override individual
colors. The System choice follows Daylight and Midnight.

The offline catalog supplies 36 language modes from 47 grammar scopes and 18
themes, including Markdown, Rust, Swift, JavaScript, TypeScript, React, Python,
C/C++, Go, HTML, CSS, JSON, YAML, shell, SQL and Dockerfile. Some scopes
support embedded content. New files use the best matching filename or suffix
and otherwise open as plain text. OS-level file associations remain separate.

**Install from file** accepts a standalone TextMate grammar (`.tmLanguage.json`
or XML plist), a named VS Code color theme (`.json` or `.jsonc`), or a data-only
ZIP or VSIX with VS Code contributions. Choose a trusted file with a unique
filename, IDs and scopes. Installing a single theme applies it immediately.
Use the Installed list to disable, re-enable or remove imported packs.
Built-in packs ship with the application. Removing a language keeps the text
and rechecks file associations. Removing the selected theme restores System.

For a quick test save this UTF-8 grammar as `notes.tmLanguage.json`, install
it and open a `.notes` file containing `TODO` and `DONE`.

```json
{
  "name": "Notes",
  "scopeName": "source.notes",
  "fileTypes": ["notes"],
  "patterns": [{"match": "\\b(TODO|DONE)\\b", "name": "keyword.control.notes"}]
}
```

Each import is limited to 1 MiB. All imported packs together must fit in
2 MiB of encoded local preferences, including disabled ones. Native pickers
use the first chosen file. The app never executes extension scripts. It handles
a subset of language configurations and workbench colors. A worker or grammar
failure leaves the text editable. For supported fields, large-document behavior
and limits see the [component guide](https://github.com/daybrite/day-piece-document-editor#languages-and-themes).
The catalog is generated in the sibling `day-document-editor-extensions` project.

## Implementation

[The Rust host](src/lib.rs) installs Day's native menus, file activation, theme
observer, preferences and window handlers. It opens the component's generated
asset directory with `editor_site()`. Only trusted application code and bundled
configuration run in the site. [File access](src/files.rs) stays in Rust, with
opaque document IDs, bounded transfers and a separate recovery stream.
[The workspace](resource/assets/workspace.js) manages CodeMirror states, tabs,
commands and responsive controls. All interface labels come through
[generated Day accessors](src/labels.rs) in English and French. The examples
are original sample publications.

## Verification

```sh
cargo fmt --all --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
day lint
day launch -t macos-appkit --script dayscript/demo.yaml --themes light,dark
day launch -t macos-appkit --script dayscript/files.yaml
day launch -t macos-appkit --script dayscript/extensions.yaml
day build -t web-dom
npm ci --prefix tests
tests/node_modules/.bin/playwright install chromium webkit
DAY_WEB_DRIVER_PLAYWRIGHT=tests node tests/workspace.mjs
```

Choose any target from [Day.toml](Day.toml) for the portable [walkthrough](dayscript/demo.yaml).
It checks Markdown, spelling requests, syntax changes, custom highlighting, search,
replacement, undo and tab management. Each theme produces writing, highlighting,
extensions, search and metadata screenshots. The [file script](dayscript/files.yaml) uses
DayScript's simulated desktop file dialogs. The [extension script](dayscript/extensions.yaml)
saves, installs, uses and removes a synthetic grammar through those dialogs. The browser tests use synthetic text,
exercise all syntax modes and check a byte-for-byte UTF-8 BOM and CRLF round trip.
These tests do not exercise physical keyboards, screen readers or real spelling
suggestions. Run scripts with a disposable profile because they change settings.

Application code is MPL-2.0. [Original resources](resource/README.md) are CC-BY-SA-4.0.
The editor component preserves the licenses for CodeMirror and other bundled packages.
