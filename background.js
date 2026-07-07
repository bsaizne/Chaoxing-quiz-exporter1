// 学习通题库导出器 - 后台服务
// 负责数据持久化和查询

const STORAGE_KEY = 'chaoxing_quiz_db';

// ========== 工具函数 ==========

function generateId(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    const chr = text.charCodeAt(i);
    hash = ((hash << 5) - hash) + chr;
    hash |= 0;
  }
  return 'q_' + Math.abs(hash).toString(36);
}

// ========== 存储管理 ==========

async function loadAll() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || [];
}

async function saveAll(questions) {
  await chrome.storage.local.set({ [STORAGE_KEY]: questions });
}

async function addQuestions(newQuestions) {
  const existing = await loadAll();
  const existingIds = new Set(existing.map((q) => q.id));
  let added = 0;

  for (const q of newQuestions) {
    const id = q.id || generateId(q.title);
    if (!existingIds.has(id)) {
      existing.push({ ...q, id });
      existingIds.add(id);
      added++;
    } else {
      // 如果已存在，更新用户答案和解析
      const idx = existing.findIndex((e) => e.id === id);
      if (idx !== -1) {
        if (q.userAnswer) existing[idx].userAnswer = q.userAnswer;
        if (q.explanation) existing[idx].explanation = q.explanation;
      }
    }
  }

  await saveAll(existing);
  return added;
}

async function clearAll() {
  await chrome.storage.local.remove(STORAGE_KEY);
}

async function searchQuestions(keyword) {
  const all = await loadAll();
  if (!keyword || !keyword.trim()) return all;

  const kw = keyword.trim().toLowerCase();
  return all.filter((q) => {
    if (q.title && q.title.toLowerCase().includes(kw)) return true;
    if (q.options && q.options.some((o) => o.toLowerCase().includes(kw))) return true;
    if (q.answer && q.answer.toLowerCase().includes(kw)) return true;
    return false;
  });
}

async function getStats() {
  const all = await loadAll();
  const typeCount = {};
  for (const q of all) {
    typeCount[q.type] = (typeCount[q.type] || 0) + 1;
  }
  return {
    total: all.length,
    byType: typeCount,
    courses: [...new Set(all.map((q) => q.course).filter(Boolean))],
    chapters: [...new Set(all.map((q) => q.chapter).filter(Boolean))]
  };
}

// ========== 消息监听 ==========

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'QUESTIONS_CAPTURED':
      addQuestions(message.payload).then((added) => {
        if (sender.tab) {
          // 通知内容脚本已存储
          try {
            chrome.tabs.sendMessage(sender.tab.id, {
              type: 'QUESTIONS_STORED',
              count: message.payload.length,
              added
            });
          } catch (e) { /* ignore */ }
        }
        sendResponse({ added });
      });
      return true; // 保持通道开放

    case 'SEARCH_QUESTIONS':
      searchQuestions(message.keyword).then((results) => {
        sendResponse({ questions: results });
      });
      return true;

    case 'GET_STATS':
      getStats().then((stats) => {
        sendResponse({ stats });
      });
      return true;

    case 'CLEAR_ALL':
      clearAll().then(() => {
        sendResponse({ success: true });
      });
      return true;

    case 'EXPORT_ALL':
      loadAll().then((all) => {
        sendResponse({ questions: all });
      });
      return true;
  }
});

// ========== 安装时的默认数据 ==========

chrome.runtime.onInstalled.addListener(() => {
  console.log('[题库导出器] 已安装，可以开始抓取题目了');
});
