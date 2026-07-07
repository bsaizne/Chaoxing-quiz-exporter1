// 学习通题库抓取内容脚本
// 在 *.chaoxing.com/* 和 *.xueyinonline.com/* 页面运行

(function () {
  'use strict';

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

  function getQuestionType(el) {
    const text = el.textContent || '';
    if (/多选题|多选题/.test(text)) return 'multiple';
    if (/单选题|单选题/.test(text)) return 'single';
    if (/判断题|判断题/.test(text)) return 'judge';
    if (/填空题|填空题/.test(text)) return 'fill';
    if (/简答题|简答题|论述题|论述题/.test(text)) return 'essay';
    return 'unknown';
  }

  // ========== 题型中文映射 ==========

  const TYPE_LABELS = {
    single: '单选题',
    multiple: '多选题',
    judge: '判断题',
    fill: '填空题',
    essay: '简答题',
    unknown: '未知题型'
  };

  // ========== DOM 解析核心（适配作业页面） ==========

  function parseQuestions() {
    const questions = [];

    // 只使用最精确的选择器，避免匹配到外层容器
    const questionDivs = document.querySelectorAll('.TiMu .questionLi');

    console.log(`[题库导出器] 找到 ${questionDivs.length} 个题目`);

    questionDivs.forEach((qDiv) => {
      try {
        const q = parseSingleQuestion(qDiv);
        if (q && q.title) {
          const course = getCourseName();
          const chapter = getChapterName();
          questions.push({ ...q, course, chapter });
        }
      } catch (e) {
        console.warn('[题库导出器] 解析题目失败:', e);
      }
    });

    return questions;
  }

  function parseSingleQuestion(qDiv) {
    // ----- 题型 -----
    let type = 'unknown';
    const typeSpan = qDiv.querySelector('.colorShallow');
    if (typeSpan) {
      type = getQuestionType(typeSpan);
    } else {
      const markItem = qDiv.closest('.mark_item');
      if (markItem) {
        const typeTit = markItem.querySelector('.type_tit');
        if (typeTit) type = getQuestionType(typeTit);
      }
    }

    // ----- 标题 -----
    let title = '';
    const qtEl = qDiv.querySelector('.qtContent, .workTextWrap');
    if (qtEl) {
      title = qtEl.textContent.trim();
    } else {
      const nameEl = qDiv.querySelector('.mark_name, h3.mark_name');
      if (nameEl) {
        let raw = nameEl.textContent.trim();
        // 去掉 "(单选题, 5分)" 和序号
        raw = raw.replace(/\(\s*[^)]*\s*\)/g, '').replace(/^\d+\s*[.、]\s*/, '').trim();
        if (raw) title = raw;
      }
    }
    if (!title) return null;

    // ----- 选项（严格限制在当前题目内） -----
    const options = [];
    if (type === 'single' || type === 'multiple') {
      const ul = qDiv.querySelector('ul.mark_letter, ul.qtDetail');
      if (ul) {
        ul.querySelectorAll('li').forEach((li) => {
          const t = li.textContent.trim();
          if (t && /^[A-Za-z]/.test(t)) options.push(t);
        });
      }
    }

    // ----- 答案 -----
    let answer = '';
    const keyArea = qDiv.querySelector('.mark_key, .element-invisible-hidden, [class*="rightAnswer"], .answer');
    if (keyArea) {
      const txt = keyArea.textContent;
      // 必须包含 "正确答案:" 前缀，后面跟纯大写字母组合（如 E、ABCE）
      const m = txt.match(/正确答案[：:]\s*([A-Zε]{1,10})(?:\s|$|[^A-Zε])/i);
      if (m) {
        answer = m[1].toUpperCase();
      }
    }

    // ----- 用户答案 -----
    let userAnswer = '';
    const stuAns = qDiv.querySelector('.stuAnswerContent');
    if (stuAns) {
      userAnswer = stuAns.textContent.trim();
    }
    if (!userAnswer) {
      const userEl = qDiv.querySelector('.Zy_ulT, .user-answer, .studentAnswer, .myans');
      if (userEl) {
        userAnswer = userEl.textContent.trim();
      }
    }

    return {
      id: generateId(title),
      type,
      title,
      options,
      answer,
      userAnswer,
      timestamp: Date.now()
    };
  }

  function getCourseName() {
    const el = document.querySelector(
      '.course-name, .clazz, .class-name, [class*="course"], .main-title, .topTitle'
    );
    return el ? el.textContent.trim() : '未知课程';
  }

  function getChapterName() {
    const el = document.querySelector(
      '.chapter-name, .chapter-title, .catalog-name, [class*="chapter"], .cur'
    );
    if (el) return el.textContent.trim();

    // 从 URL 中尝试提取章节信息
    const match = window.location.href.match(/chapterId=([^&]+)/);
    if (match) return '章节:' + match[1];
    return '未知章节';
  }

  // ========== 发送消息到 background ==========

  function sendQuestions(questions) {
    if (!questions || questions.length === 0) return;

    chrome.runtime.sendMessage(
      {
        type: 'QUESTIONS_CAPTURED',
        payload: questions
      },
      (response) => {
        if (chrome.runtime.lastError) {
          console.warn('[题库导出器] 消息发送失败:', chrome.runtime.lastError.message);
          return;
        }
        console.log(`[题库导出器] 已发送 ${questions.length} 道题, 服务端去重后新增 ${response?.added || 0} 道`);
      }
    );
  }

  // ========== 页面扫描逻辑 ==========

  function scanPage() {
    const questions = parseQuestions();
    if (questions.length > 0) {
      sendQuestions(questions);
      console.log(`[题库导出器] 本次扫描到 ${questions.length} 道题`);
    }
  }

  // ========== 自动扫描 ==========

  // 首次延迟扫描（等待页面加载）
  setTimeout(scanPage, 2000);
  // 二次扫描（等待动态内容）
  setTimeout(scanPage, 5000);

  // MutationObserver 监听 DOM 变化
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        // 延迟扫描避免频繁触发
        clearTimeout(window._quizScanTimer);
        window._quizScanTimer = setTimeout(() => {
          // 只在新添加的节点附近扫描，简化处理直接全扫
          scanPage();
        }, 1000);
        break;
      }
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  console.log('[题库导出器] 已启动，正在监听题目加载...');

  // ========== 暴露给弹出窗口的即时抓取接口 ==========

  // 监听来自 popup 的抓取请求
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SCAN_NOW') {
      const questions = parseQuestions();
      sendQuestions(questions);
      sendResponse({ count: questions.length, questions });
      return true;
    }
    if (message.type === 'GET_PAGE_INFO') {
      sendResponse({
        course: getCourseName(),
        chapter: getChapterName(),
        url: window.location.href,
        title: document.title
      });
      return true;
    }
  });
})();
