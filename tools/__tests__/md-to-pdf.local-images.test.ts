/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  buildGitlabStyleHtmlDocument,
  buildHtmlDocumentFromMdFile,
  embedLocalImageAsDataUri,
  resolveLocalImagePath,
  rewriteLocalImageSrcsInHtml,
} from '../md-to-pdf.js';

/** 1x1 透明 PNG */
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

describe('md-to-pdf local images', () => {
  it('resolveLocalImagePath 相对路径相对 baseDir', () => {
    const base = '/docs/spec';
    assert.equal(resolveLocalImagePath('./filter.png', base), path.normalize('/docs/spec/filter.png'));
    assert.equal(resolveLocalImagePath('../assets/a.png', base), path.normalize('/docs/assets/a.png'));
    assert.equal(resolveLocalImagePath('https://example.com/a.png', base), null);
    assert.equal(resolveLocalImagePath('data:image/png;base64,aa', base), null);
  });

  it('embedLocalImageAsDataUri 将本地 png 嵌入为 data URI', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'md-pdf-img-'));
    const imgPath = path.join(dir, 'filter.png');
    await writeFile(imgPath, TINY_PNG);

    const dataUri = embedLocalImageAsDataUri('./filter.png', dir);
    assert.match(dataUri, /^data:image\/png;base64,/);
    assert.ok(dataUri.length > 'data:image/png;base64,'.length);
  });

  it('embedLocalImageAsDataUri 文件不存在时保留原路径', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'md-pdf-img-missing-'));
    assert.equal(embedLocalImageAsDataUri('./missing.png', dir), './missing.png');
  });

  it('rewriteLocalImageSrcsInHtml 改写 img src', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'md-pdf-img-html-'));
    await writeFile(path.join(dir, 'grid.png'), TINY_PNG);
    const html = '<p><img src="./grid.png" alt="现有列设置"></p>';
    const out = rewriteLocalImageSrcsInHtml(html, dir);
    assert.match(out, /src="data:image\/png;base64,/);
    assert.doesNotMatch(out, /src="\.\/grid\.png"/);
  });

  it('buildGitlabStyleHtmlDocument 带 baseDir 时嵌入 Markdown 图片', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'md-pdf-img-md-'));
    await writeFile(path.join(dir, 'filter-77.png'), TINY_PNG);
    const md = '![目标查询条件设置](./filter-77.png)\n';
    const html = buildGitlabStyleHtmlDocument(md, 'demo', { baseDir: dir });
    assert.match(html, /src="data:image\/png;base64,/);
    assert.doesNotMatch(html, /src="\.\/filter-77\.png"/);
  });

  it('buildHtmlDocumentFromMdFile 按 md 所在目录解析相对图片', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'md-pdf-img-file-'));
    const nested = path.join(dir, 'chapter');
    await mkdir(nested);
    await writeFile(path.join(nested, 'grid.png'), TINY_PNG);
    const mdPath = path.join(nested, 'spec.md');
    await writeFile(mdPath, '## 表格\n\n![现有列设置](./grid.png)\n');

    const { html } = await buildHtmlDocumentFromMdFile(mdPath);
    assert.match(html, /src="data:image\/png;base64,/);
    assert.doesNotMatch(html, /src="\.\/grid\.png"/);
  });
});
