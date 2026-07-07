// 学习通题库导出器 - 弹出窗口逻辑

// ========== 题型中文映射 ==========

const TYPE_LABELS = {
  single: '单选题',
  multiple: '多选题',
  judge: '判断题',
  fill: '填空题',
  essay: '简答题',
  unknown: '未知题型'
};

// ========== DOM 引用 ==========

const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const searchInput = $('#searchInput');
const resultList = $('#resultList');
const statTotal = $('#statTotal');
const statDetail = $('#statDetail');
const btnScan = $('#btnScan');
const btnExport = $('#btnExport');
const btnClear = $('#btnClear');
const searchCount = $('#searchCount');
const pageInfo = $('#pageInfo');
const toggleAnswer = $('#toggleAnswer');
const toggleLabel = $('#toggleLabel');

// ========== 工具函数 ==========

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function highlightText(text, keyword) {
  if (!keyword || !keyword.trim()) return escapeHtml(text);
  const kw = keyword.trim();
  const escaped = escapeHtml(text);
  const regex = new RegExp(`(${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return escaped.replace(regex, '<span class="highlight">$1</span>');
}

// ========== 渲染题目列表 ==========

let currentQuestions = [];
let currentKeyword = '';

function renderQuestions(questions, keyword) {
  currentQuestions = questions;
  currentKeyword = keyword || '';

  if (!questions || questions.length === 0) {
    resultList.innerHTML = `<div class="empty-state">${keyword ? '没有找到匹配的题目' : '暂无数据，请先抓取题目'}</div>`;
    searchCount.textContent = '';
    return;
  }

  const showAns = toggleAnswer.checked;
  const showLabel = toggleLabel.checked;

  let html = '';
  questions.forEach((q, index) => {
    const typeClass = 'type-' + (q.type || 'unknown');
    const typeLabel = TYPE_LABELS[q.type] || '未知题型';

    html += `<div class="question-card">`;
    html += `<div class="question-header">`;
    html += `<span class="type-badge ${typeClass}">${typeLabel}</span>`;
    html += `<span style="font-size:11px;color:#9ca3af;">#${index + 1}</span>`;
    html += `</div>`;

    html += `<div class="question-title">${highlightText(q.title, currentKeyword)}</div>`;

    // 选项
    if (q.options && q.options.length > 0) {
      html += `<ul class="question-options">`;
      q.options.forEach((opt) => {
        html += `<li>${highlightText(opt, currentKeyword)}</li>`;
      });
      html += `</ul>`;
    }

    // 正确答案
    if (showAns && q.answer) {
      html += `<div class="question-answer">✓ ${highlightText(q.answer, currentKeyword)}</div>`;
    }
    // 用户选择的答案
    if (q.userAnswer && showLabel) {
      html += `<div class="question-user-answer">✎ ${highlightText(q.userAnswer, currentKeyword)}</div>`;
    }

    // 元信息
    html += `<div class="question-meta">`;
    if (q.course && q.course !== '未知课程') html += `${escapeHtml(q.course)} · `;
    if (q.chapter && q.chapter !== '未知章节') html += `${escapeHtml(q.chapter)} · `;
    html += `${new Date(q.timestamp).toLocaleString()}`;
    html += `</div>`;

    html += `</div>`;
  });

  resultList.innerHTML = html;
  searchCount.textContent = `共 ${questions.length} 条结果`;
}

// ========== 开关事件监听 ==========

toggleAnswer.addEventListener('change', () => {
  renderQuestions(currentQuestions, currentKeyword);
});

toggleLabel.addEventListener('change', () => {
  renderQuestions(currentQuestions, currentKeyword);
});

// ========== 发送消息到 background ==========

function sendMessage(msg) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (response) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(response);
      }
    });
  });
}

// ========== 发送消息到当前标签页的内容脚本 ==========

function sendToContent(tabId, msg) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, msg, (response) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
      } else {
        resolve(response);
      }
    });
  });
}

// ========== 刷新统计数据 ==========

async function refreshStats() {
  try {
    const { stats } = await sendMessage({ type: 'GET_STATS' });
    statTotal.textContent = stats.total;

    const parts = [];
    for (const [type, count] of Object.entries(stats.byType)) {
      if (count > 0) {
        parts.push(`${TYPE_LABELS[type] || type}: ${count}`);
      }
    }
    statDetail.textContent = parts.join(' | ');

    // 课程信息
    if (stats.courses && stats.courses.length > 0) {
      pageInfo.textContent = `课程: ${stats.courses.join(', ')}`;
    }
  } catch (e) {
    console.warn('刷新统计失败:', e);
  }
}

// ========== 搜索 ==========

let searchTimer = null;

searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(async () => {
    const keyword = searchInput.value;
    try {
      const { questions } = await sendMessage({ type: 'SEARCH_QUESTIONS', keyword });
      renderQuestions(questions, keyword);
    } catch (e) {
      console.warn('搜索失败:', e);
    }
  }, 300);
});

// ========== 抓取当前页面 ==========

btnScan.addEventListener('click', async () => {
  btnScan.textContent = '⏳ 抓取中...';
  btnScan.disabled = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab.url.includes('chaoxing.com') && !tab.url.includes('xueyinonline.com')) {
      resultList.innerHTML = `<div class="empty-state">当前不是学习通页面<br>请在 chaoxing.com 页面使用</div>`;
      return;
    }

    // 通知内容脚本立即抓取
    try {
      const result = await sendToContent(tab.id, { type: 'SCAN_NOW' });
      if (result && result.count > 0) {
        // 等待存储完成后刷新
        setTimeout(async () => {
          await refreshStats();
          // 自动搜索显示新抓取的
          const keyword = searchInput.value;
          const { questions } = await sendMessage({ type: 'SEARCH_QUESTIONS', keyword });
          renderQuestions(questions, keyword);
        }, 500);
        resultList.innerHTML = `<div class="empty-state">✅ 已抓取 ${result.count} 道题，正在更新...</div>`;
      } else {
        resultList.innerHTML = `<div class="empty-state">未找到新题目<br>请确保页面中有已加载的题目</div>`;
      }
    } catch (e) {
      // 内容脚本未加载
      resultList.innerHTML = `<div class="empty-state">内容脚本未加载，请刷新学习通页面后重试</div>`;
    }
  } catch (e) {
    console.error('抓取失败:', e);
    resultList.innerHTML = `<div class="empty-state">抓取出错: ${e.message}</div>`;
  } finally {
    btnScan.textContent = '抓取当前页面';
    btnScan.disabled = false;
  }
});

// ========== 导出功能 ==========

const TYPE_TAGS = { single:'[单选]', multiple:'[多选]', judge:'[判断]', fill:'[填空]', essay:'[简答]' };

function groupByCourseChapter(questions) {
  const groups = {};
  for (const q of questions) {
    const key = `${q.course || '未知课程'} / ${q.chapter || '未知章节'}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(q);
  }
  return groups;
}

function formatExportText(questions) {
  const groups = groupByCourseChapter(questions);
  const lines = [];
  const now = new Date();

  lines.push('┌────────────────────────────────────────────┐');
  lines.push('│            📚 学习通题库导出              │');
  lines.push('│                                            │');
  lines.push(`│  导出时间: ${now.toLocaleString().padEnd(27)}│`);
  lines.push(`│  题目总数: ${String(questions.length).padStart(4)} 题${' '.repeat(17)}│`);
  lines.push('└────────────────────────────────────────────┘');
  lines.push('');

  let globalIdx = 0;

  for (const [group, qs] of Object.entries(groups)) {
    lines.push('╔════════════════════════════════════════════╗');
    lines.push(`║  ${group}`);
    lines.push(`║  ${qs.length} 道题`);
    lines.push('╚════════════════════════════════════════════╝');
    lines.push('');

    qs.forEach((q) => {
      globalIdx++;
      const tag = TYPE_TAGS[q.type] || '[未知]';
      lines.push(`  ${String(globalIdx).padStart(3)}. ${tag} ${q.title}`);
      lines.push('');

      if (q.options && q.options.length > 0) {
        q.options.forEach((opt) => {
          lines.push(`       ${opt.trim()}`);
        });
        lines.push('');
      }
      if (q.answer) {
        lines.push(`       ── 答案: ${q.answer}`);
        lines.push('');
      }
      if (q.userAnswer) {
        lines.push(`       ── 我选择的选项: ${q.userAnswer}`);
        lines.push('');
      }
      lines.push(`       · · · · · · · · · · · · · · · ·`);
      lines.push('');
    });
  }

  lines.push('╔════════════════════════════════════════════╗');
  lines.push('║                       统计汇总');
  const typeCount = {};
  for (const q of questions) {
    typeCount[q.type] = (typeCount[q.type] || 0) + 1;
  }
  for (const [type, count] of Object.entries(typeCount)) {
    const label = TYPE_LABELS[type] || type;
    lines.push(`║  ${label.padEnd(8)} ${String(count).padStart(4)} 题`);
  }
  lines.push(`║  ──────────────────────────`);
  lines.push(`║  合计${' '.repeat(6)} ${String(questions.length).padStart(4)} 题`);
  lines.push('╚════════════════════════════════════════════╝');
  lines.push('');

  return lines.join('\n');
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function exportTXT(questions) {
  const text = formatExportText(questions);
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `题库导出_${new Date().toISOString().slice(0, 10)}.txt`);
}

function exportDOCX(questions) {
  const groups = groupByCourseChapter(questions);
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const children = [];

  // 封面标题
  children.push(
    new docx.Paragraph({
      text: '学习通题库导出',
      heading: docx.HeadingLevel.HEADING_1,
      alignment: docx.AlignmentType.CENTER,
      spacing: { after: 200 }
    })
  );
  children.push(
    new docx.Paragraph({
      text: `导出时间: ${now.toLocaleString()}    题目总数: ${questions.length} 题`,
      alignment: docx.AlignmentType.CENTER,
      spacing: { after: 400 }
    })
  );

  let globalIdx = 0;

  for (const [group, qs] of Object.entries(groups)) {
    children.push(
      new docx.Paragraph({
        text: group,
        heading: docx.HeadingLevel.HEADING_2,
        spacing: { before: 400, after: 200 }
      })
    );
    children.push(
      new docx.Paragraph({
        text: `${qs.length} 道题`,
        spacing: { after: 200 },
        italics: true
      })
    );

    qs.forEach((q) => {
      globalIdx++;
      const tag = TYPE_TAGS[q.type] || '[未知]';
      children.push(
        new docx.Paragraph({
          children: [
            new docx.TextRun({ text: `${globalIdx}. ${tag} `, bold: true }),
            new docx.TextRun({ text: q.title })
          ],
          spacing: { before: 300, after: 100 }
        })
      );

      if (q.options && q.options.length > 0) {
        q.options.forEach((opt) => {
          children.push(
            new docx.Paragraph({
              text: `    ${opt}`,
              indent: { left: 400 },
              spacing: { after: 40 }
            })
          );
        });
      }

      if (q.answer) {
        children.push(
          new docx.Paragraph({
            text: `答案: ${q.answer}`,
            spacing: { before: 80, after: 40 },
            indent: { left: 400 }
          })
        );
      }
      if (q.userAnswer) {
        children.push(
          new docx.Paragraph({
            text: `我选择的选项: ${q.userAnswer}`,
            spacing: { before: 80, after: 40 },
            indent: { left: 400 }
          })
        );
      }

      children.push(
        new docx.Paragraph({
          text: '───────────────────',
          spacing: { before: 100, after: 100 },
          color: '999999'
        })
      );
    });
  }

  // 统计
  children.push(
    new docx.Paragraph({
      text: '统计汇总',
      heading: docx.HeadingLevel.HEADING_2,
      spacing: { before: 400, after: 200 }
    })
  );
  const typeCount = {};
  for (const q of questions) {
    typeCount[q.type] = (typeCount[q.type] || 0) + 1;
  }
  for (const [type, count] of Object.entries(typeCount)) {
    children.push(
      new docx.Paragraph({
        text: `${TYPE_LABELS[type] || type}: ${count} 题`,
        spacing: { after: 60 }
      })
    );
  }
  children.push(
    new docx.Paragraph({
      text: `合计: ${questions.length} 题`,
      bold: true,
      spacing: { before: 100 }
    })
  );

  const doc = new docx.Document({
    creator: '学课通',
    title: `题库导出_${dateStr}`,
    description: `学习通题库导出，共 ${questions.length} 题`,
    styles: { default: { document: { run: { size: '21pt', font: '微软雅黑' } } } },
    sections: [{ children }]
  });

  docx.Packer.toBlob(doc).then((blob) => {
    downloadBlob(blob, `题库导出_${dateStr}.docx`);
  });
}

function exportPDF(questions) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF('p', 'mm', 'a4');
  const pageW = doc.internal.pageSize.getWidth();
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);

  // 封面
  doc.setFontSize(20);
  doc.text('学习通题库导出', pageW / 2, 30, { align: 'center' });
  doc.setFontSize(12);
  doc.text(`导出时间: ${now.toLocaleString()}`, pageW / 2, 42, { align: 'center' });
  doc.text(`题目总数: ${questions.length} 题`, pageW / 2, 50, { align: 'center' });

  const groups = groupByCourseChapter(questions);
  let yPos = 65;
  let globalIdx = 0;

  for (const [group, qs] of Object.entries(groups)) {
    // 检查是否需要新页
    if (yPos > 250) { doc.addPage(); yPos = 20; }

    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text(group, 14, yPos);
    yPos += 7;
    doc.setFontSize(10);
    doc.setFont(undefined, 'italic');
    doc.text(`${qs.length} 道题`, 14, yPos);
    yPos += 8;
    doc.setFont(undefined, 'normal');

    qs.forEach((q) => {
      globalIdx++;
      const tag = TYPE_TAGS[q.type] || '[未知]';

      // 检查换页
      if (yPos > 265) { doc.addPage(); yPos = 20; }

      doc.setFontSize(11);
      doc.setFont(undefined, 'bold');
      const titleText = `${globalIdx}. ${tag} ${q.title}`;
      const titleLines = doc.splitTextToSize(titleText, pageW - 28);
      doc.text(titleLines, 14, yPos);
      yPos += titleLines.length * 5 + 3;

      if (q.options && q.options.length > 0) {
        doc.setFontSize(10);
        doc.setFont(undefined, 'normal');
        q.options.forEach((opt) => {
          if (yPos > 270) { doc.addPage(); yPos = 20; }
          const optLines = doc.splitTextToSize(`    ${opt}`, pageW - 30);
          doc.text(optLines, 18, yPos);
          yPos += optLines.length * 4.5;
        });
        yPos += 2;
      }

      if (q.answer) {
        if (yPos > 270) { doc.addPage(); yPos = 20; }
        doc.setFontSize(10);
        doc.setTextColor(5, 150, 105);
        doc.text(`答案: ${q.answer}`, 18, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += 5;
      }
      if (q.userAnswer) {
        if (yPos > 270) { doc.addPage(); yPos = 20; }
        doc.setFontSize(10);
        doc.setTextColor(217, 119, 6);
        doc.text(`我选择的选项: ${q.userAnswer}`, 18, yPos);
        doc.setTextColor(0, 0, 0);
        yPos += 5;
      }

      yPos += 3;
    });
  }

  // 统计页
  doc.addPage();
  doc.setFontSize(16);
  doc.setFont(undefined, 'bold');
  doc.text('统计汇总', pageW / 2, 30, { align: 'center' });
  doc.setFontSize(12);
  doc.setFont(undefined, 'normal');
  const typeCount = {};
  for (const q of questions) {
    typeCount[q.type] = (typeCount[q.type] || 0) + 1;
  }
  let sy = 45;
  for (const [type, count] of Object.entries(typeCount)) {
    doc.text(`${TYPE_LABELS[type] || type}: ${count} 题`, 30, sy);
    sy += 9;
  }
  doc.setFont(undefined, 'bold');
  doc.text(`合计: ${questions.length} 题`, 30, sy + 5);

  doc.save(`题库导出_${dateStr}.pdf`);
}

// ========== 导出按钮 ==========

btnExport.addEventListener('click', async () => {
  try {
    const { questions } = await sendMessage({ type: 'EXPORT_ALL' });

    if (!questions || questions.length === 0) {
      alert('暂无数据，请先抓取题目');
      return;
    }

    const format = document.getElementById('formatSelect').value;

    switch (format) {
      case 'docx':
        exportDOCX(questions);
        break;
      case 'pdf':
        exportPDF(questions);
        break;
      default:
        exportTXT(questions);
        break;
    }
  } catch (e) {
    console.error('导出失败:', e);
    alert('导出失败: ' + e.message);
  }
});

// ========== 清空数据 ==========

btnClear.addEventListener('click', async () => {
  if (!confirm('确定要清空所有题库数据吗？此操作不可撤销。')) return;

  try {
    await sendMessage({ type: 'CLEAR_ALL' });
    resultList.innerHTML = `<div class="empty-state">数据已清空</div>`;
    await refreshStats();
  } catch (e) {
    console.error('清空失败:', e);
  }
});

// ========== 初始化 ==========

document.addEventListener('DOMContentLoaded', async () => {
  await refreshStats();

  // 如果有关键词参数（来自快捷键），自动搜索
  const params = new URLSearchParams(window.location.search);
  const initKeyword = params.get('q');
  if (initKeyword) {
    searchInput.value = initKeyword;
    try {
      const { questions } = await sendMessage({ type: 'SEARCH_QUESTIONS', keyword: initKeyword });
      renderQuestions(questions, initKeyword);
    } catch (e) { /* ignore */ }
  }
});
