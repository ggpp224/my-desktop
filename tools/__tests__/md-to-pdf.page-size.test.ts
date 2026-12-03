/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildGitlabStyleHtmlDocument,
  resolveMdPdfPageSize,
  toElectronPdfPageSize,
} from '../md-to-pdf.js';

describe('md-to-pdf page size', () => {
  it('默认内容宽为 A4 210×297', () => {
    assert.deepEqual(resolveMdPdfPageSize(), { widthMm: 210, heightMm: 297 });
    assert.deepEqual(resolveMdPdfPageSize({}), { widthMm: 210, heightMm: 297 });
  });

  it('可指定宽度，高度按 √2 推算', () => {
    assert.deepEqual(resolveMdPdfPageSize({ contentWidthMm: 297 }), {
      widthMm: 297,
      heightMm: Math.round(297 * Math.SQRT2),
    });
  });

  it('可同时指定宽高，并夹紧非法值', () => {
    assert.deepEqual(resolveMdPdfPageSize({ contentWidthMm: 420, contentHeightMm: 594 }), {
      widthMm: 420,
      heightMm: 594,
    });
    assert.equal(resolveMdPdfPageSize({ contentWidthMm: 10 }).widthMm, 120);
    assert.equal(resolveMdPdfPageSize({ contentWidthMm: 9999 }).widthMm, 800);
  });

  it('Electron pageSize 使用微米', () => {
    assert.deepEqual(toElectronPdfPageSize({ widthMm: 210, heightMm: 297 }), {
      width: 210_000,
      height: 297_000,
    });
  });

  it('HTML @page size 写入指定内容宽度', () => {
    const html = buildGitlabStyleHtmlDocument('# hi\n\n| a | b |\n| - | - |\n| 1 | 2 |', 'wide', {
      contentWidthMm: 297,
      contentHeightMm: 420,
    });
    assert.match(html, /@page\s*\{[^}]*size:\s*297mm\s+420mm/s);
  });
});
