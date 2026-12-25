# Tasks Kanban View（任务看板）

一个 Obsidian 插件：抓取整个库中的所有 Markdown 任务（含已完成与未完成），并以两列看板展示，按文件名分组。

[English](./README.en.md)

## 效果展示
![alt text](image.png)

## 功能特性

- **抓取全部任务**：扫描库中所有 Markdown 文件，收集 `- [ ]` 与 `- [x]` 任务。
- **两列看板**：「未完成」与「已完成」两列，列内按文件名分组显示小标题。
- **拖拽卡片**：在列间拖动卡片即可切换完成状态，并自动回写源文件（桌面鼠标拖拽，移动端长按后拖动）。
- **勾选切换**：直接点击卡片复选框标记完成或取消。
- **点击跳转**：点击任务文本跳转到源文件对应行。
- **自定义设置**：列名称、列颜色、每列排序方式。
- **代码块内配置**：在代码块中写入简单键值对，覆盖该看板的设置。
- **中英文界面**：设置界面支持中英文切换，默认中文。

## 使用方法

在任意笔记中插入 `kanban` 代码块：

````markdown
```kanban
```
````

或者打开命令面板（Ctrl/Cmd + P）执行「添加看板视图 (Add kanban view)」，在光标处插入代码块。

### 代码块内配置

在代码块中写入 `键: 值` 行，可覆盖该看板的全局设置：

````markdown
```kanban
todo: 待办
done: 完成
todoColor: #e11d48
sort: time-desc
```
````

| 键 | 可选值 | 说明 |
| --- | --- | --- |
| `todo` / `done` | 任意文字 | 列标题 |
| `todoColor` / `doneColor` | 任意 CSS 颜色 | 列标题颜色 |
| `todoSort` / `doneSort` / `sort` | `time-desc`（近到远）、`time-asc`（远到近）、`alpha-asc`（a-z）、`alpha-desc`（z-a） | 卡片排序 |

## 设置

在「设置 → Tasks Kanban View」中：

- **语言 / Language**：切换设置界面语言，默认中文。
- **列名称**：自定义「未完成」与「已完成」两列标题。
- **列颜色**：自定义两列标题颜色（留空使用主题色）。
- **卡片排序**：时间近到远 / 远到近、字母 a-z / z-a。

## 安装

1. 构建插件：`npm run build`
2. 将 `main.js`、`manifest.json`、`styles.css` 复制到 `<库>/.obsidian/plugins/tasks-kanban-view/`
3. 在 Obsidian → 设置 → 第三方插件 中启用「Tasks Kanban View」

也可以设置环境变量 `OBSIDIAN_PLUGIN_DIR` 后运行 `npm run dev`，构建后自动复制产物。

## 开发

```bash
npm install
npm run dev      # watch 模式
npm run build    # 类型检查 + 生产构建
npm run typecheck
```

## 发布

```bash
npm version patch
```

将 `main.js`、`manifest.json`、`styles.css` 附加到 GitHub Release。