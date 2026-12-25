# Tasks Kanban View

An Obsidian plugin that collects **all** Markdown tasks in your vault (completed and open) and displays them as a two-column Kanban board, grouped by file name.

[中文](./README-zh.md)

## Screenshot

![alt text](image.png)

## Features

- **Collects every task**: scans all Markdown files for `- [ ]` and `- [x]` tasks.
- **Two-column board**: "Open" and "Done" columns, with tasks grouped under a file-name heading.
- **Drag cards**: drag a card between columns to toggle its status and write back to the source file (mouse drag on desktop, long-press drag on mobile).
- **Checkbox toggle**: tick or untick a card's checkbox to mark it done/undone.
- **Click to jump**: click a task to jump to its source line.
- **Customizable**: column names, colors, and per-column sorting.
- **Inline block config**: set simple `key: value` lines inside the code block to override settings per board.
- **Bilingual settings**: the settings UI supports Chinese/English, default Chinese.

## Usage

Insert a `kanban` code block anywhere in a note:

````markdown
```kanban
```
````

Or run the "添加看板视图 (Add kanban view)" command (Ctrl/Cmd + P) to insert the block at the cursor.

### Inline block configuration

Write `key: value` lines inside the block to override the global settings for that board:

````markdown
```kanban
todo: Todo
done: Done
todoColor: #e11d48
sort: time-desc
```
````

| Key | Values | Description |
| --- | --- | --- |
| `todo` / `done` | any text | column title |
| `todoColor` / `doneColor` | any CSS color | column title color |
| `todoSort` / `doneSort` / `sort` | `time-desc` (newest first), `time-asc` (oldest first), `alpha-asc` (a-z), `alpha-desc` (z-a) | card sorting |

## Settings

In Settings → Tasks Kanban View:

- **Language**: switch the settings UI language, default Chinese.
- **Column name**: customize the two column titles.
- **Column color**: customize the column title color (leave empty for the theme color).
- **Card sorting**: time newest/oldest first, alphabetical a-z / z-a.

## Installation

1. Build the plugin: `npm run build`
2. Copy `main.js`, `manifest.json` and `styles.css` into `<your-vault>/.obsidian/plugins/tasks-kanban-view/`
3. Enable **Tasks Kanban View** in Obsidian → Settings → Community plugins

Alternatively, set `OBSIDIAN_PLUGIN_DIR` and run `npm run dev` to copy the bundle automatically after every build.

## Development

```bash
npm install
npm run dev      # watch mode
npm run build    # type-check + production bundle
npm run typecheck
```

## Releasing

```bash
npm version patch
```

Attach `main.js`, `manifest.json` and `styles.css` to the GitHub release.
