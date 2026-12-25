# Tasks Kanban View

An Obsidian plugin that displays **all** tasks from your vault as a two-column Kanban board.

## Usage

Insert a `kanban` code block anywhere in a note:

````markdown
```kanban
```
````

Optional: configure the block inline with `key: value` lines (these override the
global settings for that block only):

````markdown
```kanban
todo: 待办
done: 完成
sort: time-desc
todoAlign: center
```
````

| Key         | Values                                                  |
| ----------- | ------------------------------------------------------- |
| `todo`      | column title (todo)                                     |
| `done`      | column title (done)                                     |
| `todoColor` / `doneColor` | any CSS color                          |
| `todoAlign` / `doneAlign` / `align` | `left` / `center` / `right`           |
| `todoSort` / `doneSort` / `sort` | `time-desc` (近到远), `time-asc` (远到近), `alpha-asc` (a-z), `alpha-desc` (z-a) |

## Features

- Collects every Markdown task (`- [ ] ...`) across the vault — both completed and open.
- Shows them in two columns, each grouped by file name.
- Toggle a task's checkbox directly from the board to mark it done/undone.
- Drag cards between columns (mouse, or long-press on touch).
- Click a task to jump to its source line.
- Settings tab: column names, colors, header alignment and per-column sorting.

## Development

```bash
npm install
npm run dev      # watch mode, rebuilds main.js
npm run build    # type-check + production bundle
npm run typecheck
```

### Loading into Obsidian

1. Build the plugin (`npm run build`).
2. Copy `main.js`, `manifest.json` and `styles.css` into
   `<your-vault>/.obsidian/plugins/tasks-kanban-view/`.
3. Enable **Tasks Kanban View** in Obsidian → Settings → Community plugins.

Or set `OBSIDIAN_PLUGIN_DIR` to the plugin folder before running `npm run dev`
to copy the bundle automatically after every build:

```powershell
$env:OBSIDIAN_PLUGIN_DIR = "C:\path\to\vault\.obsidian\plugins\tasks-kanban-view"
npm run dev
```

## Releasing

```bash
npm version patch   # bumps manifest.json and versions.json
```

Attach `main.js`, `manifest.json` and `styles.css` to the GitHub release.
