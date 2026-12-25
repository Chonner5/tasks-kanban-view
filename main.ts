import { Plugin, TFile } from "obsidian";

interface TaskItem {
	file: TFile;
	line: number;
	status: string;
	text: string;
}

const TASK_RE = /^\s*[-*+]\s+\[(.)\]\s+(.*)$/;

export default class TasksKanbanPlugin extends Plugin {
	async onload(): Promise<void> {
		this.registerMarkdownCodeBlockProcessor("kanban", (source, el) => {
			el.addClass("tasks-kanban-view");
			void this.renderKanban(el);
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

		const header = colEl.createDiv({ cls: "tasks-kanban-column-header" });
		header.createSpan({ text: title });
		header.createSpan({ cls: "tasks-kanban-count", text: String(tasks.length) });

		const body = colEl.createDiv({ cls: "tasks-kanban-column-body" });
		tasks.sort((a, b) => a.file.path.localeCompare(b.file.path));

		for (const task of tasks) {
			const card = body.createDiv({ cls: "tasks-kanban-card" });

			const checkbox = card.createEl("input", { type: "checkbox" });
			checkbox.checked = isDoneColumn;
			checkbox.addEventListener("change", () => {
				const next = checkbox.checked ? "x" : " ";
				void this.setTaskStatus(task, next).then(() => this.renderKanban(root));
			});

			const textEl = card.createSpan({ text: task.text });
			textEl.addEventListener("click", () => {
				void this.app.workspace.getLeaf(true).openFile(task.file, {
					eState: { line: task.line },
				});
			});

			const meta = card.createDiv({ cls: "tasks-kanban-meta" });
			meta.setText(`${task.file.basename}:${task.line + 1}`);
		}

		if (tasks.length === 0) {
			body.createDiv({ cls: "tasks-kanban-empty", text: "无任务" });
		}
	}
}
