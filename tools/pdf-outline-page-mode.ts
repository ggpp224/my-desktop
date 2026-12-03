/* AI 生成 By Peng.Guo */
import { PDFDocument, PDFName } from 'pdf-lib';

/**
 * 写入 /PageMode /UseOutlines，使 Chrome / Preview / Acrobat 打开时默认展开大纲侧栏。
 * 不改写既有 Outlines；仅补 Catalog 打开方式。
 */
export async function ensurePdfOpensWithOutlinePanel(pdfBytes: Buffer): Promise<Buffer> {
  const doc = await PDFDocument.load(pdfBytes, {
    updateMetadata: false,
    // 保留 Chromium tagged + outline 结构
    ignoreEncryption: true,
  });
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  const saved = await doc.save({ useObjectStreams: false, addDefaultPage: false });
  return Buffer.from(saved);
}
