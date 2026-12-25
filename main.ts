import { Plugin, TFile } from "obsidian";

interface TaskItem {
	file: TFile;
	line: number;
	status: string;
	text: string;
}

const TASK_RE = /^\s*[-*+]\s+\[(.)\]\s+(.*)$/;

// Long-press duration (ms) before a touch drag starts.
const LONG_PRESS_MS = 250;
// Movement tolerance (px) before a long-press is cancelled in favour of scrolling.
const MOVE_TOLERANCE = 10;

export default class TasksKanbanPlugin extends Plugin {
	private dragTask: TaskItem | null = null;

	async onload(): Promise<void> {
		this.registerMarkdownCodeBlockProcessor("kanban", (source, el) => {
			el.addClass("tasks-kanban-view");
			void this.renderKanban(el);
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

	async renderKanban(el: HTMLElement): Promise<void> {
		const tasks = await this.collectTasks();
		const done = tasks.filter((t) => t.status === "x" || t.status === "X");
		const todo = tasks.filter((t) => t.status !== "x" && t.status !== "X");

		el.empty();
		el.addClass("tasks-kanban-view");
		const board = el.createDiv({ cls: "tasks-kanban-board" });

		this.renderColumn(board, el, "未完成", todo, false);
		this.renderColumn(board, el, "已完成", done, true);
	}

	private renderColumn(
		board: HTMLElement,
		root: HTMLElement,
		title: string,
		tasks: TaskItem[],
		isDoneColumn: boolean
	): void {
		const colEl = board.createDiv({ cls: "tasks-kanban-column" });
		colEl.dataset.column = isDoneColumn ? "done" : "todo";

		const header = colEl.createDiv({ cls: "tasks-kanban-column-header" });
		header.createSpan({ text: title });
		header.createSpan({ cls: "tasks-kanban-count", text: String(tasks.length) });

		const body = colEl.createDiv({ cls: "tasks-kanban-column-body" });

		// Group tasks by file basename, then sort groups by basename.
		const groups = new Map<string, TaskItem[]>();
		for (const task of tasks) {
			const key = task.file.basename;
			const list = groups.get(key) ?? [];
			list.push(task);
			groups.set(key, list);
		}
		const names = [...groups.keys()].sort((a, b) =>
			a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" })
		);

		for (const name of names) {
			const groupTasks = groups.get(name) ?? [];
			groupTasks.sort((a, b) => a.line - b.line);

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
