# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

学习通题库导出器 — 一个 Chrome/Edge Manifest V3 浏览器插件，从 `chaoxing.com` / `xueyinonline.com` 作业页面抓取题库，支持关键词搜索和多格式导出（TXT / Word .docx / PDF）。

## Architecture

```
chaoxing-quiz-exporter/
├── manifest.json           # 插件入口，声明权限和脚本注入
├── icons/                  # 16/48/128 PNG 图标
├── lib/                    # 第三方 JS 库（本地加载，无需 CDN）
│   ├── docx.umd.js         # docx 库（生成 .docx 文件）
│   ├── jspdf.umd.min.js    # jsPDF 库（生成 PDF）
│   └── html2canvas.min.js  # html2canvas（HTML 转 Canvas，用于 PDF 中文渲染）
├── popup/
│   ├── popup.html          # 弹窗 UI 结构
│   ├── popup.css           # 弹窗样式（含开关组件）
│   └── popup.js            # 弹窗交互逻辑
├── content/
│   └── content.js          # 页面注入脚本（DOM 解析核心）
└── background/
    └── background.js       # Service Worker（持久化存储 + 消息路由）
```

**数据流**: content（抓取 DOM）→ chrome.runtime.sendMessage → background（存 chrome.storage.local）→ popup（查询/搜索/导出）

## Key Files

- `content/content.js` — DOM 解析逻辑，适配学习通作业页面结构（`.TiMu > .questionLi`），含 MutationObserver 监听动态加载
- `background/background.js` — 消息类型: `QUESTIONS_CAPTURED`, `SEARCH_QUESTIONS`, `GET_STATS`, `CLEAR_ALL`, `EXPORT_ALL`
- `popup/popup.js` — 搜索、渲染、导出，支持 `显示正确答案`/`我选择的选项` 两个开关，支持 TXT/Word/PDF 三种格式导出
- `lib/` — 第三方库，Chrome 插件 context 如需使用需通过 `<script>` 标签在 popup.html 中加载

## Data Structure

单个题目对象:
```json
{
  "id": "q_xxx",
  "type": "single|multiple|judge|fill|essay",
  "title": "题目内容",
  "options": ["A. xxx", "B. xxx"],
  "answer": "E",
  "userAnswer": "C",
  "course": "课程名",
  "chapter": "章节名",
  "timestamp": 1712345678000
}
```

## Common Tasks

- **调试 DOM 解析**: 在目标页面 F12 → Console 手动运行 `document.querySelectorAll('.TiMu .questionLi')` 检查容器选择器
- **刷新插件**: `edge://extensions` → 刷新图标 → 目标页面 `Ctrl+F5`
- **检查输出**: F12 → Console 查看 `[题库导出器]` 前缀日志
- **DOM 结构适配**: 学习通页面结构可能变化，需调整 content.js 中的选择器和正则

## Storage

所有数据使用 `chrome.storage.local` 存储，key 为 `chaoxing_quiz_db`。可通过 `chrome.storage.local.clear()` 在控制台手动清空。
