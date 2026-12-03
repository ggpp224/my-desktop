/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isLikelyMarkdown, resolveChatMessageFormat } from '../chatMessageFormat.js';

describe('resolveChatMessageFormat', () => {
  it('renders assistant reply with headings / lists / code fences as markdown', () => {
    assert.equal(resolveChatMessageFormat('assistant', '### 一、作用\n\n正文'), 'markdown');
    assert.equal(resolveChatMessageFormat('assistant', '步骤：\n1. 安装\n2. 运行'), 'markdown');
    assert.equal(resolveChatMessageFormat('assistant', '示例：\n```css\n.a{}\n```'), 'markdown');
  });

  it('renders assistant reply with inline bold or inline code as markdown', () => {
    assert.equal(resolveChatMessageFormat('assistant', '它的核心作用是：**允许逆向选择**。'), 'markdown');
    assert.equal(resolveChatMessageFormat('assistant', '使用 `:has()` 选择父元素'), 'markdown');
  });

  it('keeps plain assistant text as plain', () => {
    assert.equal(resolveChatMessageFormat('assistant', '已完成部署，耗时 3 分钟。'), 'plain');
    assert.equal(resolveChatMessageFormat('assistant', ''), 'plain');
  });

  it('never renders user input as markdown', () => {
    assert.equal(resolveChatMessageFormat('user', '# 不是标题\n- 也不是列表'), 'plain');
  });
});

describe('isLikelyMarkdown', () => {
  it('detects tables and links', () => {
    assert.equal(isLikelyMarkdown('| a | b |\n| - | - |'), true);
    assert.equal(isLikelyMarkdown('见 [Jenkins](https://ci.example.com/job/1)'), true);
  });

  it('ignores lone asterisks and backticks', () => {
    assert.equal(isLikelyMarkdown('3 * 4 = 12'), false);
    assert.equal(isLikelyMarkdown("it's a `"), false);
  });
});
