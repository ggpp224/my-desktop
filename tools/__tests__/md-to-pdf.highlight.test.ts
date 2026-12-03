/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildGitlabStyleHtmlDocument,
  highlightCodeFence,
  injectTableCellSoftBreaks,
  insertSoftBreaksInPlainText,
  looksLikeSqlCriteria,
  resolveCodeFenceLanguage,
} from '../md-to-pdf.js';

describe('md-to-pdf highlight', () => {
  it('识别 criteria / 过滤表达式为 SQL 系', () => {
    const sample = `# 仓库：nova-front
# 文件：packages/a/criteria.test.ts
(extAttrs is null or extAttrs not like '%url%')
and (invoiceProductId.taxCategoryId.shortName not like '%\${item}%')`;
    assert.equal(looksLikeSqlCriteria(sample), true);
    assert.equal(resolveCodeFenceLanguage(undefined, sample), 'pgsql');
  });

  it('```text / plain 不锁死 plaintext，仍按正文推断 SQL', () => {
    const sample = `# 仓库 saas-cc-web-scm
exists(select 1 from SalesStockoutBeginningDetail a where a.vAvailReturnQty > 0)`;
    assert.equal(resolveCodeFenceLanguage('text', sample), 'pgsql');
    assert.equal(resolveCodeFenceLanguage('plain', sample), 'pgsql');
    const { html, language } = highlightCodeFence(sample, 'text');
    assert.equal(language, 'pgsql');
    assert.match(html, /hljs-keyword/);
    assert.match(html, /style="[^"]*color:#a626a4/);
  });

  it('无语言标记的 criteria 块：关键字/字符串/# 元信息均有 token class 与 inline color', () => {
    const sample = `# 仓库：nova-front
(extAttrs is null or extAttrs not like '%url%')`;
    const { html, language } = highlightCodeFence(sample);
    assert.equal(language, 'pgsql');
    assert.match(html, /hljs-comment/);
    assert.match(html, /hljs-keyword/);
    assert.match(html, /hljs-string/);
    assert.match(html, /style="[^"]*color:#6a737d/);
    assert.match(html, /style="[^"]*color:#a626a4/);
    assert.match(html, /style="[^"]*color:#22863a/);
    assert.match(html, /# 仓库：nova-front/);
    assert.doesNotMatch(html, /__HASH_COMMENT_/);
  });

  it('typescript 围栏保留语言并高亮 keyword/comment', () => {
    const { html, language } = highlightCodeFence(
      `const a = 1; // comment\nfunction foo(x: string) { return x; }`,
      'ts'
    );
    assert.equal(language, 'ts');
    assert.match(html, /hljs-keyword/);
    assert.match(html, /hljs-comment/);
    assert.match(html, /style="[^"]*color:#a626a4/);
  });

  it('导出 HTML 使用高对比主题、inline token 色，并强制保留打印颜色', () => {
    const html = buildGitlabStyleHtmlDocument(
      '```ts\nconst x = \"hi\";\n```\n',
      'hl-doc'
    );
    assert.match(html, /atom-one-light|hljs-keyword|#a626a4/);
    assert.match(html, /print-color-adjust:\s*exact/);
    assert.match(html, /class="hljs language-ts"/);
    assert.match(html, /style="[^"]*color:#a626a4/);
    assert.match(html, /style="[^"]*color:#22863a/);
  });

  it('PDF 代码块自动换行，不保留 overflow 假滚动条', () => {
    const html = buildGitlabStyleHtmlDocument(
      '```ts\nconst veryLong = \"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx\";\n```\n',
      'wrap-doc'
    );
    assert.match(html, /\.gitlab-markdown-body\.markdown-body pre \{[^}]*white-space:\s*pre-wrap/s);
    assert.match(html, /\.gitlab-markdown-body\.markdown-body pre \{[^}]*overflow:\s*visible/s);
    assert.match(html, /pre > code[\s\S]*white-space:\s*pre-wrap\s*!important/);
    assert.doesNotMatch(
      html,
      /\.gitlab-markdown-body\.markdown-body pre \{[^}]*overflow:\s*auto/s
    );
  });

  it('PDF 表格单元格长串自动换行，不截断', () => {
    const html = buildGitlabStyleHtmlDocument(
      '| # | 内容 |\n| --- | --- |\n| 1 | `criteriaStr:"parentId=${categoryField}"` |\n',
      'table-wrap-doc'
    );
    assert.match(html, /@page\s*\{[^}]*size:\s*210mm\s+297mm/s);
    assert.match(
      html,
      /\.gitlab-markdown-body\.markdown-body table \{[^}]*width:\s*100%\s*!important[^}]*table-layout:\s*fixed\s*!important/s
    );
    assert.match(
      html,
      /\.gitlab-markdown-body\.markdown-body table th,\s*\.gitlab-markdown-body\.markdown-body table td \{[^}]*max-width:\s*0[^}]*overflow-wrap:\s*anywhere/s
    );
    assert.match(
      html,
      /table td code[\s\S]*overflow-wrap:\s*anywhere[\s\S]*word-break:\s*break-word/
    );
    assert.match(html, /<wbr>/);
    assert.doesNotMatch(
      html,
      /\.gitlab-markdown-body \{[^}]*max-width:\s*980px/s
    );
  });
});

describe('md-to-pdf table soft breaks', () => {
  it('长串插入 wbr，且不拆开 HTML 实体', () => {
    const plain = insertSoftBreaksInPlainText('abcdefghijklmnop', 8);
    assert.equal(plain, 'abcdefgh<wbr>ijklmnop');
    const withEntity = insertSoftBreaksInPlainText('ab&quot;cdefghijklmn', 8);
    assert.match(withEntity, /&quot;/);
    assert.doesNotMatch(withEntity, /&quot<wbr>/);
    const cell = injectTableCellSoftBreaks('<td><code>criteriaStr:&quot;parentId&quot;</code></td>');
    assert.match(cell, /criteria<wbr>Str:/);
    assert.match(cell, /&quot;/);
  });
});
