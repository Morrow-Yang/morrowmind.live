# Obsidian → 网站自动同步指南

Obsidian 是非常适合写长文的笔记工具。以下方案让你可以在 Obsidian 中直接写 blog，保存后自动推送到网站。

---

## 推荐方案：Obsidian Git 插件

### 原理

把网站项目文件夹作为 Obsidian 的 vault，安装 Git 插件后，Obsidian 就能直接操作 git：

```
你在 Obsidian 中写 blog
        ↓
Obsidian Git 插件自动 commit
        ↓
自动 push 到 GitHub
        ↓
GitHub Actions 自动构建部署
        ↓
网站自动更新
```

### 第一步：把网站项目变成 Obsidian Vault

1. 打开 Obsidian
2. 点击左下角 **打开其他库**
3. 选择你的网站项目文件夹：`c:\Users\Mingt\Documents\homepage`
4. 给这个 vault 起个名字，比如 **morrowmind**

### 第二步：安装 Obsidian Git 插件

1. 进入 Obsidian **设置** → **第三方插件**
2. 关闭 **安全模式**
3. 点击 **浏览**，搜索 **Git**
4. 安装 **Obsidian Git**（作者：Vinzent）
5. 启用插件

### 第三步：配置自动同步

进入 Obsidian Git 插件设置：

| 设置项 | 推荐值 | 说明 |
|--------|--------|------|
| **Commit message** | `vault backup: {{date}}` | 自动提交信息 |
| **Pull updates on startup** | ✅ | 启动时拉取最新 |
| **Commit and sync on save** | ✅ | 保存时自动提交并推送 |
| **Auto backup interval** | 5 | 每 5 分钟自动备份 |
| **Auto pull interval** | 10 | 每 10 分钟自动拉取 |

### 第四步：配置远程仓库

Obsidian Git 插件会自动使用已有的 git 配置。但需要确认远程仓库正确：

打开 Obsidian 命令面板（`Ctrl+P`），输入 **Git: Edit remotes**，确认远程是 `morrowmind`。

如果远程不对，在终端执行：

```bash
git remote add morrowmind https://github.com/Morrow-Yang/morrowmind.live.git
```

---

## 使用流程

### 写新文章

1. 在 Obsidian 中，进入 `src/content/blog/`
2. 新建 Markdown 文件（如 `04.md`）
3. 文章开头必须包含 frontmatter：

```markdown
---
title: '文章标题'
description: '简短描述'
pubDate: 'Apr 19 2026'
heroImage: '../../assets/blog-placeholder-3.jpg'
---

正文内容...
```

4. **保存文件**（`Ctrl+S`）
5. Obsidian Git 会自动 commit + push
6. 等待 1-2 分钟，网站自动更新

### 修改旧文章

直接打开 `src/content/blog/` 下的文件编辑，保存即自动推送。

---

## 替代方案：文件夹软链接（进阶）

如果你不想把整个项目作为 vault，可以只链接 blog 文件夹：

### Windows PowerShell

```powershell
# 在 Obsidian vault 中创建指向网站 blog 的链接
New-Item -ItemType SymbolicLink -Path "C:\Users\Mingt\Documents\Obsidian Vault\blog" -Target "C:\Users\Mingt\Documents\homepage\src\content\blog"
```

然后在 Obsidian 中编辑 `blog/` 下的文件，保存后回到项目目录手动 `git push`。

---

## 常见问题

**Q: 为什么保存后网站没有立即更新？**
A: GitHub Actions 构建需要 1-2 分钟。可以在仓库 Actions 页面查看进度。

**Q: 能在 Obsidian 中预览网站效果吗？**
A: Obsidian 的预览模式可以查看 Markdown 渲染效果，但网站样式（CSS）需要实际部署后才能看到。

**Q: 图片怎么处理？**
A: 目前需要手动把图片放入 `src/assets/` 目录。后续可以配置 Obsidian 的图片自动复制到 assets。

---

## 快速参考卡

| 操作 | 快捷键/方式 |
|------|-----------|
| 保存并推送 | `Ctrl+S`（已开启 auto sync） |
| 手动提交 | `Ctrl+P` → Git: Commit |
| 手动推送 | `Ctrl+P` → Git: Push |
| 查看状态 | `Ctrl+P` → Git: Open source control view |
| 拉取更新 | `Ctrl+P` → Git: Pull |
