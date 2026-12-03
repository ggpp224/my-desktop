/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildGitlabStyleHtmlDocument,
  extractMarkdownHeadingOutline,
} from '../md-to-pdf.js';

describe('md-to-pdf outline', () => {
  const sample = `# 一级标题

前言

## 二级 A

内容

### 三级 A.1

更多

## 二级 B

\`\`\`md
# 代码块内不算大纲
\`\`\`

#### 四级细节
`;

  it('从 Markdown 提取多级标题，忽略围栏内 #', () => {
    assert.deepEqual(extractMarkdownHeadingOutline(sample), [
      { level: 1, text: '一级标题' },
      { level: 2, text: '二级 A' },
      { level: 3, text: '三级 A.1' },
      { level: 2, text: '二级 B' },
      { level: 4, text: '四级细节' },
    ]);
  });

  it('HTML 将标题映射为真实 h1–h6（供 Electron generateDocumentOutline）', () => {
    const html = buildGitlabStyleHtmlDocument(sample, 'outline-demo');
    assert.match(html, /<h1>一级标题<\/h1>/);
    assert.match(html, /<h2>二级 A<\/h2>/);
    assert.match(html, /<h3>三级 A\.1<\/h3>/);
    assert.match(html, /<h2>二级 B<\/h2>/);
    assert.match(html, /<h4>四级细节<\/h4>/);
    // 代码块内标题不得变成大纲用的独立 heading
    assert.doesNotMatch(html, /<h1>代码块内不算大纲<\/h1>/);
  });

  it('注入中文字体栈与标题防孤立分页样式', () => {
    const html = buildGitlabStyleHtmlDocument('# 中文\n\n正文', 'zh');
    assert.match(html, /PingFang SC/);
    assert.match(html, /Microsoft YaHei/);
    assert.match(html, /Noto Sans CJK SC|Source Han Sans SC/);
    assert.match(html, /page-break-after:\s*avoid/);
    assert.match(html, /break-after:\s*avoid/);
  });
});
