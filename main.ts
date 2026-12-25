import { App, Plugin, PluginSettingTab, Setting, TFile } from "obsidian";

interface TaskItem {
	file: TFile;
	line: number;
	status: string;
	text: string;
}

type SortMode = "time-desc" | "time-asc" | "alpha-asc" | "alpha-desc";
type AlignMode = "left" | "center" | "right";

interface TasksKanbanSettings {
	todoName: string;
	doneName: string;
	todoColor: string;
	doneColor: string;
	todoAlign: AlignMode;
	doneAlign: AlignMode;
	todoSort: SortMode;
	doneSort: SortMode;
}

const DEFAULT_SETTINGS: TasksKanbanSettings = {
	todoName: "未完成-Todo",
	doneName: "已完成-Done",
	todoColor: "",
	doneColor: "",
	todoAlign: "left",
	doneAlign: "left",
	todoSort: "alpha-asc",
	doneSort: "alpha-asc",
};

interface ColumnConfig {
	name: string;
	color: string;
	align: AlignMode;
	sort: SortMode;
}

const TASK_RE = /^\s*[-*+]\s+\[(.)\]\s+(.*)$/;

// Long-press duration (ms) before a touch drag starts.
const LONG_PRESS_MS = 250;
// Movement tolerance (px) before a long-press is cancelled in favour of scrolling.
const MOVE_TOLERANCE = 10;

const SORT_ALIASES: Record<string, SortMode> = {
	"time-desc": "time-desc",
	"time-asc": "time-asc",
	"alpha-asc": "alpha-asc",
	"alpha-desc": "alpha-desc",
	"近到远": "time-desc",
	"远到近": "time-asc",
	"a-z": "alpha-asc",
	"z-a": "alpha-desc",
	az: "alpha-asc",
	za: "alpha-desc",
	newest: "time-desc",
	oldest: "time-asc",
};

const ALIGN_VALUES: Record<string, AlignMode> = {
	left: "left",
	center: "center",
	right: "right",
};

export default class TasksKanbanPlugin extends Plugin {
	settings: TasksKanbanSettings = DEFAULT_SETTINGS;
	private dragTask: TaskItem | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();

		this.registerMarkdownCodeBlockProcessor("kanban", (source, el) => {
			el.addClass("tasks-kanban-view");
			el.dataset.kanbanSource = source;
			void this.renderKanban(el, source);
		});

		this.addCommand({
			id: "add-kanban-view",
			name: "添加看板视图 (Add kanban view)",
			editorCallback: (editor) => {
				const cursor = editor.getCursor();
				editor.replaceRange("```kanban\n\n```\n", cursor);
				editor.setCursor({ line: cursor.line + 1, ch: 0 });
			},
		});

		this.addSettingTab(new TasksKanbanSettingTab(this.app, this));
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	/** Collect every task (completed and uncompleted) from all markdown files. */
	async collectTasks(): Promise<TaskItem[]> {
		const files = this.app.vault.getMarkdownFiles();
		const tasks: TaskItem[] = [];

		for (const file of files) {
			const content = await this.app.vault.cachedRead(file);
			const lines = content.split("\n");
			for (let i = 0; i < lines.length; i++) {
				const match = TASK_RE.exec(lines[i]);
				if (!match) continue;
				tasks.push({ file, line: i, status: match[1], text: match[2].trim() });
			}
		}
		return tasks;
	}

	/** Write a new checkbox status character back to the task's source line. */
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

	/** Move a task to the done/open column, writing back to the source file. */
	private moveTask(task: TaskItem, isDoneColumn: boolean, root: HTMLElement): void {
		const isCurrentlyDone = task.status === "x" || task.status === "X";
		if (isDoneColumn === isCurrentlyDone) return;
		const next = isDoneColumn ? "x" : " ";
		void this.setTaskStatus(task, next).then(() => this.renderKanban(root));
	}

	/** Parse simple "key: value" lines from the ```kanban code block. */
	private parseBlockConfig(source: string): Partial<TasksKanbanSettings> {
		const cfg: Partial<TasksKanbanSettings> = {};

		for (const raw of source.split("\n")) {
			const line = raw.trim();
			if (!line) continue;
			const m = /^([\w\u4e00-\u9fa5-]+)\s*[:：=]\s*(.+)$/.exec(line);
			if (!m) continue;
			const key = m[1].toLowerCase().replace(/[\s_-]/g, "");
			const value = m[2].trim();
			if (!value) continue;

			switch (key) {
				case "todo":
				case "todoname":
					cfg.todoName = value;
					break;
				case "done":
				case "donename":
					cfg.doneName = value;
					break;
				case "todocolor":
				case "todocolour":
					cfg.todoColor = value;
					break;
				case "donecolor":
				case "donecolour":
					cfg.doneColor = value;
					break;
				case "todoalign": {
					const a = ALIGN_VALUES[value.toLowerCase()];
					if (a) cfg.todoAlign = a;
					break;
				}
				case "donealign": {
					const a = ALIGN_VALUES[value.toLowerCase()];
					if (a) cfg.doneAlign = a;
					break;
				}
				case "align": {
					const a = ALIGN_VALUES[value.toLowerCase()];
					if (a) {
						cfg.todoAlign = a;
						cfg.doneAlign = a;
					}
					break;
				}
				case "todosort": {
					const s = SORT_ALIASES[value.toLowerCase()];
					if (s) cfg.todoSort = s;
					break;
				}
				case "donesort": {
					const s = SORT_ALIASES[value.toLowerCase()];
					if (s) cfg.doneSort = s;
					break;
				}
				case "sort": {
					const s = SORT_ALIASES[value.toLowerCase()];
					if (s) {
						cfg.todoSort = s;
						cfg.doneSort = s;
					}
					break;
				}
			}
		}
		return cfg;
	}

	async renderKanban(el: HTMLElement, source?: string): Promise<void> {
		const blockSource = source ?? el.dataset.kanbanSource ?? "";
		const cfg: TasksKanbanSettings = { ...this.settings, ...this.parseBlockConfig(blockSource) };

		const tasks = await this.collectTasks();
		const done = tasks.filter((t) => t.status === "x" || t.status === "X");
		const todo = tasks.filter((t) => t.status !== "x" && t.status !== "X");

		el.empty();
		el.addClass("tasks-kanban-view");
		const board = el.createDiv({ cls: "tasks-kanban-board" });

		this.renderColumn(board, el, {
			name: cfg.todoName,
			color: cfg.todoColor,
			align: cfg.todoAlign,
			sort: cfg.todoSort,
		}, todo, false);
		this.renderColumn(board, el, {
			name: cfg.doneName,
			color: cfg.doneColor,
			align: cfg.doneAlign,
			sort: cfg.doneSort,
		}, done, true);
	}

	private renderColumn(
		board: HTMLElement,
		root: HTMLElement,
		config: ColumnConfig,
		tasks: TaskItem[],
		isDoneColumn: boolean
	): void {
		const colEl = board.createDiv({ cls: "tasks-kanban-column" });
		colEl.dataset.column = isDoneColumn ? "done" : "todo";

		const header = colEl.createDiv({ cls: "tasks-kanban-column-header" });
		header.style.justifyContent =
			config.align === "center" ? "center" : config.align === "right" ? "flex-end" : "flex-start";
		const titleEl = header.createSpan({ text: config.name });
		if (config.color) titleEl.style.color = config.color;
		header.createSpan({ cls: "tasks-kanban-count", text: String(tasks.length) });

		const body = colEl.createDiv({ cls: "tasks-kanban-column-body" });

		// Group tasks by file basename.
		const groups = new Map<string, TaskItem[]>();
		for (const task of tasks) {
			const key = task.file.basename;
			const list = groups.get(key) ?? [];
			list.push(task);
			groups.set(key, list);
		}

		// Order groups by the configured sort mode.
		const names = [...groups.keys()].sort((a, b) => {
			const groupA = groups.get(a) ?? [];
			const groupB = groups.get(b) ?? [];
			switch (config.sort) {
				case "time-desc":
					return (
						this.fileMtime(groupB) - this.fileMtime(groupA) ||
						a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
					);
				case "time-asc":
					return (
						this.fileMtime(groupA) - this.fileMtime(groupB) ||
						a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
					);
				case "alpha-desc":
					return b.localeCompare(a, undefined, { numeric: true, sensitivity: "base" });
				case "alpha-asc":
				default:
					return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
			}
		});

		for (const name of names) {
			const groupTasks = groups.get(name) ?? [];
			groupTasks.sort((x, y) => x.line - y.line);

			const groupHeader = body.createDiv({ cls: "tasks-kanban-group-header" });
			groupHeader.setText(name);

			for (const task of groupTasks) {
				this.renderCard(body, root, task, isDoneColumn, colEl);
			}
		}

		if (tasks.length === 0) {
			body.createDiv({ cls: "tasks-kanban-empty", text: "无任务" });
		}

		this.attachDropTarget(body, colEl, root, isDoneColumn);
	}

	private fileMtime(group: TaskItem[]): number {
		return group[0]?.file.stat?.mtime ?? 0;
	}

	private renderCard(
		body: HTMLElement,
		root: HTMLElement,
		task: TaskItem,
		isDoneColumn: boolean,
		colEl: HTMLElement
	): void {
		const card = body.createDiv({ cls: "tasks-kanban-card" });

		const checkbox = card.createEl("input", { type: "checkbox" });
		checkbox.checked = isDoneColumn;
		checkbox.addEventListener("change", () => {
			this.moveTask(task, checkbox.checked, root);
		});

		const textEl = card.createSpan({ text: task.text });
		textEl.addEventListener("click", () => {
			void this.app.workspace.getLeaf(true).openFile(task.file, {
				eState: { line: task.line },
			});
		});

		this.attachDragSource(card, root, task, colEl);
	}

	private attachDragSource(
		card: HTMLElement,
		root: HTMLElement,
		task: TaskItem,
		colEl: HTMLElement
	): void {
		// --- Desktop: native HTML5 drag and drop ---
		card.draggable = true;
		card.addEventListener("dragstart", (e) => {
			this.dragTask = task;
			card.addClass("is-dragging");
			if (e.dataTransfer) {
				e.dataTransfer.effectAllowed = "move";
				e.dataTransfer.setData("text/plain", task.text);
			}
		});
		card.addEventListener("dragend", () => {
			this.dragTask = null;
			card.removeClass("is-dragging");
			this.clearDropTargets(root);
		});

		// --- Touch: long-press then drag ---
		this.attachTouchDrag(card, root, task);
	}

	private attachDropTarget(
		body: HTMLElement,
		colEl: HTMLElement,
		root: HTMLElement,
		isDoneColumn: boolean
	): void {
		body.addEventListener("dragover", (e) => {
			if (!this.dragTask) return;
			e.preventDefault();
			if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
			colEl.addClass("is-drop-target");
		});
		body.addEventListener("dragleave", () => colEl.removeClass("is-drop-target"));
		body.addEventListener("drop", (e) => {
			e.preventDefault();
			colEl.removeClass("is-drop-target");
			if (!this.dragTask) return;
			this.moveTask(this.dragTask, isDoneColumn, root);
			this.dragTask = null;
		});
	}

	private attachTouchDrag(card: HTMLElement, root: HTMLElement, task: TaskItem): void {
		let longPressTimer: number | null = null;
		let dragging = false;
		let ghost: HTMLElement | null = null;
		let startX = 0;
		let startY = 0;

		const cancelTimer = () => {
			if (longPressTimer !== null) {
				window.clearTimeout(longPressTimer);
				longPressTimer = null;
			}
		};

		card.addEventListener("touchstart", (e) => {
			if (e.touches.length !== 1) return;
			const touch = e.touches[0];
			startX = touch.clientX;
			startY = touch.clientY;
			dragging = false;

			cancelTimer();
			longPressTimer = window.setTimeout(() => {
				longPressTimer = null;
				dragging = true;
				card.addClass("is-dragging");
				ghost = this.createGhost(card, touch.clientX, touch.clientY);
				document.body.append(ghost);
			}, LONG_PRESS_MS);
		}, { passive: true });

		card.addEventListener("touchmove", (e) => {
			const touch = e.touches[0];
			if (!touch) return;

			if (!dragging) {
				if (
					Math.abs(touch.clientX - startX) > MOVE_TOLERANCE ||
					Math.abs(touch.clientY - startY) > MOVE_TOLERANCE
				) {
					cancelTimer();
				}
				return;
			}

			e.preventDefault();
			if (ghost) {
				ghost.style.left = `${touch.clientX}px`;
				ghost.style.top = `${touch.clientY}px`;
			}
			this.highlightColumn(root, this.findDropColumn(touch.clientX, touch.clientY));
		}, { passive: false });

		card.addEventListener("touchend", (e) => {
			cancelTimer();
			if (!dragging) return;
			dragging = false;

			if (ghost) {
				ghost.remove();
				ghost = null;
			}
			card.removeClass("is-dragging");

			const touch = e.changedTouches[0];
			const target = touch ? this.findDropColumn(touch.clientX, touch.clientY) : null;
			this.highlightColumn(root, null);
			if (target) {
				this.moveTask(task, target.dataset.column === "done", root);
			}
		});

		card.addEventListener("touchcancel", () => {
			cancelTimer();
			dragging = false;
			if (ghost) {
				ghost.remove();
				ghost = null;
			}
			card.removeClass("is-dragging");
			this.highlightColumn(root, null);
		});
	}

	private createGhost(card: HTMLElement, x: number, y: number): HTMLElement {
		const ghost = document.createElement("div");
		ghost.addClass("tasks-kanban-ghost");
		ghost.setText(card.querySelector("span")?.textContent ?? "");
		ghost.style.left = `${x}px`;
		ghost.style.top = `${y}px`;
		return ghost;
	}

	private findDropColumn(x: number, y: number): HTMLElement | null {
		const element = document.elementFromPoint(x, y);
		if (!element) return null;
		return element.closest(".tasks-kanban-column") as HTMLElement | null;
	}

	private highlightColumn(root: HTMLElement, target: HTMLElement | null): void {
		root.querySelectorAll(".tasks-kanban-column").forEach((col) => {
			col.classList.toggle("is-drop-target", col === target);
		});
	}

	private clearDropTargets(root: HTMLElement): void {
		root.querySelectorAll(".tasks-kanban-column").forEach((col) => {
			col.classList.remove("is-drop-target");
		});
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

		containerEl.createEl("h2", { text: "Tasks Kanban View" });
		containerEl.createEl("p", {
			text: "看板代码块示例：```kanban\nsort: time-desc\ndone: 完成\n```",
			cls: "setting-item-description",
		});

		this.addColumnSection(containerEl, "未完成-Todo", "todo");
		this.addColumnSection(containerEl, "已完成-Done", "done");
	}

	private addColumnSection(containerEl: HTMLElement, label: string, key: "todo" | "done"): void {
		const s = this.plugin.settings;

		containerEl.createEl("h3", { text: `${label} 列` });

		new Setting(containerEl)
			.setName("列名称")
			.setDesc("自定义该列的标题文字")
			.addText((text) =>
				text
					.setValue(key === "todo" ? s.todoName : s.doneName)
					.onChange(async (value) => {
						if (key === "todo") s.todoName = value;
						else s.doneName = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("列颜色")
			.setDesc("标题文字颜色，留空使用主题色")
			.addColorPicker((picker) =>
				picker
					.setValue(key === "todo" ? s.todoColor : s.doneColor)
					.onChange(async (value) => {
						if (key === "todo") s.todoColor = value;
						else s.doneColor = value;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("对齐方式")
			.addDropdown((dd) =>
				dd
					.addOption("left", "左对齐")
					.addOption("center", "居中对齐")
					.addOption("right", "右对齐")
					.setValue(key === "todo" ? s.todoAlign : s.doneAlign)
					.onChange(async (value) => {
						const align = value as AlignMode;
						if (key === "todo") s.todoAlign = align;
						else s.doneAlign = align;
						await this.plugin.saveSettings();
					})
			);

		new Setting(containerEl)
			.setName("卡片排序")
			.addDropdown((dd) =>
				dd
					.addOption("time-desc", "时间：近到远")
					.addOption("time-asc", "时间：远到近")
					.addOption("alpha-asc", "字母：a-z")
					.addOption("alpha-desc", "字母：z-a")
					.setValue(key === "todo" ? s.todoSort : s.doneSort)
					.onChange(async (value) => {
						const sort = value as SortMode;
						if (key === "todo") s.todoSort = sort;
						else s.doneSort = sort;
						await this.plugin.saveSettings();
					})
			);
	}
}
