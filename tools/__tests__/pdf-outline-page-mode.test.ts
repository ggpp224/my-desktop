/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PDFDocument, PDFName, PDFRef } from 'pdf-lib';
import { ensurePdfOpensWithOutlinePanel } from '../pdf-outline-page-mode.js';

describe('pdf-outline-page-mode', () => {
  it('写入 PageMode=UseOutlines，并保留既有 /Outlines', async () => {
    const doc = await PDFDocument.create();
    doc.addPage();
    // 挂一个最小 Outlines 字典，模拟 Chromium 已生成书签
    const outlines = doc.context.obj({
      Type: 'Outlines',
      Count: 0,
    });
    const outlinesRef = doc.context.register(outlines);
    doc.catalog.set(PDFName.of('Outlines'), outlinesRef);

    const raw = Buffer.from(await doc.save({ useObjectStreams: false }));
    const next = await ensurePdfOpensWithOutlinePanel(raw);
    const text = next.toString('latin1');
    assert.match(text, /\/PageMode\s*\/UseOutlines/);
    assert.match(text, /\/Outlines\s+\d+\s+0\s+R/);

    const reloaded = await PDFDocument.load(next);
    assert.equal(reloaded.catalog.get(PDFName.of('PageMode'))?.toString(), '/UseOutlines');
    assert.ok(reloaded.catalog.get(PDFName.of('Outlines')) instanceof PDFRef);
  });
});
