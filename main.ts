import {
	App,
	ItemView,
	Plugin,
	PluginSettingTab,
	Setting,
	TFile,
	WorkspaceLeaf,
} from "obsidian";

const VIEW_TYPE_KANBAN = "tasks-kanban-view";

interface TasksKanbanSettings {
	includeDone: boolean;
	excludedFolders: string;
}

const DEFAULT_SETTINGS: TasksKanbanSettings = {
	includeDone: true,
	excludedFolders: "",
};

interface TaskItem {
	file: TFile;
	line: number;
	status: string;
	text: string;
}

interface KanbanColumn {
	key: string;
	title: string;
	statuses: string[];
}

const COLUMNS: KanbanColumn[] = [
	{ key: "todo", title: "Todo", statuses: [" "] },
	{ key: "doing", title: "In Progress", statuses: ["/"] },
	{ key: "done", title: "Done", statuses: ["x", "X"] },
	{ key: "cancelled", title: "Cancelled", statuses: ["-"] },
];

const TASK_RE = /^\s*[-*+]\s+\[(.)\]\s+(.*)$/;

export default class TasksKanbanPlugin extends Plugin {
	settings: TasksKanbanSettings = DEFAULT_SETTINGS;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registerView(VIEW_TYPE_KANBAN, (leaf) => new KanbanBoardView(leaf, this));

		this.addRibbonIcon("kanban-square", "Open Tasks Kanban View", () => {
			void this.activateView();
		});

		this.addCommand({
			id: "open-tasks-kanban-view",
			name: "Open Tasks Kanban View",
			callback: () => {
				void this.activateView();
			},
		});

		this.addSettingTab(new TasksKanbanSettingTab(this.app, this));
	}

	onunload(): void {
		// Views are detached automatically by Obsidian.
	}

	async activateView(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE_KANBAN);
		if (existing.length > 0) {
			this.app.workspace.revealLeaf(existing[0]);
			return;
		}
		const leaf = this.app.workspace.getLeaf(true);
		await leaf.setViewState({ type: VIEW_TYPE_KANBAN, active: true });
		this.app.workspace.revealLeaf(leaf);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** Collect tasks from all markdown files in the vault. */
	async collectTasks(): Promise<TaskItem[]> {
		const excluded = this.settings.excludedFolders
			.split(",")
			.map((f) => f.trim())
			.filter((f) => f.length > 0);

		const files = this.app.vault.getMarkdownFiles();
		const tasks: TaskItem[] = [];

		for (const file of files) {
			if (excluded.some((folder) => file.path.startsWith(folder))) continue;

			const content = await this.app.vault.cachedRead(file);
			const lines = content.split("\n");
			for (let i = 0; i < lines.length; i++) {
				const match = TASK_RE.exec(lines[i]);
				if (!match) continue;

				const status = match[1];
				tasks.push({ file, line: i, status, text: match[2].trim() });
			}
		}
		return tasks;
	}

	/** Toggle the status character of the task at the given line. */
	async setTaskStatus(task: TaskItem, newStatus: string): Promise<void> {
		const content = await this.app.vault.read(task.file);
		const lines = content.split("\n");
		const line = lines[task.line];
		if (line === undefined) return;

		lines[task.line] = line.replace(TASK_RE, (_m, _s, text: string) => {
			const prefix = line.slice(0, line.indexOf("[") + 1);
			return `${prefix}${newStatus}] ${text}`;
		});
		await this.app.vault.modify(task.file, lines.join("\n"));
	}
}

class KanbanBoardView extends ItemView {
	private readonly plugin: TasksKanbanPlugin;
	private unsubscribe: () => void = () => {};

	constructor(leaf: WorkspaceLeaf, plugin: TasksKanbanPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_KANBAN;
	}

	getDisplayText(): string {
		return "Tasks Kanban";
	}

	getIcon(): string {
		return "kanban-square";
	}

	async onOpen(): Promise<void> {
		this.registerEvent(
			this.app.vault.on("modify", () => void this.refresh())
		);
		this.registerEvent(
			this.app.vault.on("delete", () => void this.refresh())
		);
		this.registerEvent(
			this.app.vault.on("create", () => void this.refresh())
		);
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => void this.refresh())
		);
		await this.refresh();
	}

	async onClose(): Promise<void> {
		this.unsubscribe();
		this.contentEl.empty();
	}

	async refresh(): Promise<void> {
		const tasks = await this.plugin.collectTasks();
		const container = this.contentEl;
		container.empty();
		container.addClass("tasks-kanban-view");

		const board = container.createDiv({ cls: "tasks-kanban-board" });

		for (const column of COLUMNS) {
			const statuses = column.statuses;
			if (column.key === "done" && !this.plugin.settings.includeDone) continue;

			const columnTasks = tasks
				.filter((t) => statuses.includes(t.status))
				.filter((t) => t.status !== "x" || this.plugin.settings.includeDone)
				.sort((a, b) => a.file.path.localeCompare(b.file.path));

			const colEl = board.createDiv({ cls: "tasks-kanban-column" });
			colEl.dataset.column = column.key;

			const header = colEl.createDiv({ cls: "tasks-kanban-column-header" });
			header.createSpan({ text: column.title });
			header.createSpan({
				cls: "tasks-kanban-count",
				text: String(columnTasks.length),
			});

			const body = colEl.createDiv({ cls: "tasks-kanban-column-body" });

			for (const task of columnTasks) {
				const card = body.createDiv({ cls: "tasks-kanban-card" });
				const checkbox = card.createEl("input", { type: "checkbox" });
				checkbox.checked = task.status === "x" || task.status === "X";
				checkbox.addEventListener("change", () => {
					const next = checkbox.checked ? "x" : " ";
					void this.plugin.setTaskStatus(task, next).then(() => this.refresh());
				});

				const textEl = card.createSpan({ text: task.text });
				textEl.addEventListener("click", () => {
					void this.app.workspace.getLeaf(false).openFile(task.file, {
						eState: { line: task.line },
					});
				});

				const meta = card.createDiv({ cls: "tasks-kanban-meta" });
				meta.setText(`${task.file.basename}:${task.line + 1}`);
			}

			if (columnTasks.length === 0) {
				body.createDiv({ cls: "tasks-kanban-empty", text: "No tasks" });
			}
		}
	}
}

class TasksKanbanSettingTab extends PluginSettingTab {
	private readonly plugin: TasksKanbanPlugin;

	constructor(app: App, plugin: TasksKanbanPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setName("Include done tasks")
			.setDesc("Show completed tasks on the Kanban board.")
			.addToggle((toggle) =>
				toggle
					.setValue(this.plugin.settings.includeDone)
					.onChange(async (value) => {
						this.plugin.settings.includeDone = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("Excluded folders")
			.setDesc("Comma-separated folder paths to ignore, e.g. Archive, Templates")
			.addText((text) =>
				text
					.setPlaceholder("Archive, Templates")
					.setValue(this.plugin.settings.excludedFolders)
					.onChange(async (value) => {
						this.plugin.settings.excludedFolders = value;
						await this.plugin.saveSettings();
					})
			);
	}
}
