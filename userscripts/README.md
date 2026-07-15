# Treehole 成绩增强脚本

安装 Tampermonkey 后，新建脚本并粘贴 `treehole-grade-enhancer.user.js` 的全部内容，保存后刷新已登录的 Treehole 成绩页。

脚本仅读取页面上的 `.semester-block` 与 `.course-row`，不发送成绩或登录信息；等级制规则与自定义映射仅保存于浏览器 `localStorage`。

首次测试请确认：

- 页面上方出现“成绩增强”控制面板；
- 选择“研究生”后，字母等级课程显示增强 GPA 并计入汇总；
- 切换“百分制着色 / 四分制着色”后，课程行颜色变化；
- 自定义规则刷新页面后仍保留。
