# Tasks Kanban View

An Obsidian plugin that displays tasks (`- [ ] ...`) from your vault as a Kanban board.

## Features

- Groups Markdown tasks into Todo / In Progress / Done / Cancelled columns.
- Toggle a task's checkbox directly from the board.
- Click a task to jump to its source line.
- Setting to include/exclude done tasks and excluded folders.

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
