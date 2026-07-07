# xuextonext PRD

**项目原名：** chaoxing-quiz-exporter
**新名称：** xuextonext（学课通）
**类型：** Chrome/Edge Manifest V3 浏览器插件
**定位：** 从 `chaoxing.com` / `xueyinonline.com` 作业页面抓取题库，支持搜索和多格式导出

---

## PRD 需求列表

### 1. 项目重命名
- 将目录 `chaoxing-quiz-exporter` 重命名为 `xuextonext`
- 更新 `CLAUDE.md`、`manifest.json` 中的项目名称和描述

### 2. 增加导出格式
- 当前仅支持 TXT 格式导出
- 需要增加 **Word (.docx)** 和 **PDF** 两种导出格式
- 保留原有的 TXT 导出不变
- 在 popup 界面增加格式选择器

### 3. 导出答案解析
- 当前 `content.js` 中 `parseSingleQuestion()` 只抓取了 `answer`（正确答案）和 `userAnswer`（用户答案）
- 需要额外抓取页面中的**解析/答案解析**（如 `.mark_explain`、`.analysis` 等选择器内的内容）
- 解析内容需要在导出时附在题目后面展示
- 同时需要在数据模型 `question` 中增加 `explanation` 字段

### 4. 署名/版权信息
- 在插件 popup 界面增加署名区域，显示开发者信息和 GitHub 项目链接
- 例如底部展示："Powered by xxx | GitHub: https://github.com/xxx/xuextonext"
- 链接可点击跳转

### 5. [待补充]
