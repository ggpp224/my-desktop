/* AI 生成 By Peng.Guo */
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import {
  buildHtmlDocumentFromMdFile,
  getMermaidMinJsPath,
  toElectronPdfPageSize,
  type MdPdfLayoutOptions,
  type MdPdfPageSizeMm,
} from '../tools/md-to-pdf.js';
import { ensurePdfOpensWithOutlinePanel } from '../tools/pdf-outline-page-mode.js';

const PDF_RENDER_DELAY_MS = 500;
/** 大文档排版 + printToPDF 预留时间 */
const LOAD_TIMEOUT_MS = 120_000;
const MERMAID_RENDER_TIMEOUT_MS = 90_000;

async function runMermaidDiagrams(win: BrowserWindow): Promise<void> {
  const script = `
    (async () => {
      await new Promise((resolve, reject) => {
        if (globalThis.mermaid) {
          resolve();
          return;
        }
        const existing = document.querySelector('script[data-md-pdf-mermaid]');
        if (existing) {
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', () => reject(new Error('Mermaid 脚本加载失败')), { once: true });
          return;
        }
        const s = document.createElement('script');
        s.src = './mermaid.min.js';
        s.setAttribute('data-md-pdf-mermaid', '1');
        s.onload = () => resolve();
        s.onerror = () => reject(new Error('Mermaid 脚本加载失败'));
        document.head.appendChild(s);
      });
      const mermaid = globalThis.mermaid;
      if (!mermaid) throw new Error('Mermaid 未就绪');
      mermaid.initialize({
        startOnLoad: false,
        theme: 'neutral',
        securityLevel: 'loose',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      });
      const blocks = Array.from(document.querySelectorAll('pre.md-mermaid-pending'));
      for (let i = 0; i < blocks.length; i++) {
        const el = blocks[i];
        const raw = el.getAttribute('data-diagram') || '';
        let code = '';
        try {
          code = decodeURIComponent(raw);
        } catch {
          code = raw;
        }
        code = code.trim();
        if (!code) continue;
        const id = 'md-pdf-mermaid-' + i;
        try {
          const { svg } = await mermaid.render(id, code);
          const wrap = document.createElement('div');
          wrap.className = 'mermaid-svg-wrap';
          wrap.innerHTML = svg;
          el.replaceWith(wrap);
        } catch (err) {
          const errEl = document.createElement('pre');
          errEl.className = 'mermaid-error';
          errEl.textContent = 'Mermaid 渲染失败: ' + (err && err.message ? err.message : String(err));
          el.replaceWith(errEl);
        }
      }
      return { count: blocks.length };
    })()
  `;
  const mermaidTimeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('Mermaid 图表渲染超时')), MERMAID_RENDER_TIMEOUT_MS);
  });
  await Promise.race([win.webContents.executeJavaScript(script, true), mermaidTimeout]);
}

async function waitForPageReady(win: BrowserWindow): Promise<void> {
  await new Promise((r) => setTimeout(r, PDF_RENDER_DELAY_MS));
  try {
    await win.webContents.executeJavaScript(
      `(async () => {
        if (document.fonts && document.fonts.ready) await document.fonts.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      })()`,
      true
    );
  } catch {
    // 预览页无脚本错误时忽略
  }
}

function previewWindowSize(pageSize: MdPdfPageSizeMm): { width: number; height: number } {
  // ~96dpi 估算，保证宽页预览不挤；下限兼容原 A4 窗口
  const width = Math.max(1280, Math.round((pageSize.widthMm * 96) / 25.4));
  const height = Math.max(900, Math.round((pageSize.heightMm * 96) / 25.4));
  return { width: Math.min(width, 2400), height: Math.min(height, 1600) };
}

async function printHtmlToPdf(
  html: string,
  options?: { renderMermaid?: boolean; pageSize?: MdPdfPageSizeMm }
): Promise<Buffer> {
  const pageSize = options?.pageSize ?? { widthMm: 210, heightMm: 297 };
  const { width, height } = previewWindowSize(pageSize);
  const win = new BrowserWindow({
    show: false,
    width,
    height,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });
  const tempDir = await mkdtemp(path.join(tmpdir(), 'md-pdf-'));
  const htmlPath = path.join(tempDir, 'preview.html');
  try {
    if (options?.renderMermaid) {
      await copyFile(getMermaidMinJsPath(), path.join(tempDir, 'mermaid.min.js'));
    }
    await writeFile(htmlPath, html, 'utf8');
    const loadDone = win.loadFile(htmlPath);
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('渲染 HTML 超时')), LOAD_TIMEOUT_MS);
    });
    await Promise.race([loadDone, timeout]);
    if (options?.renderMermaid) {
      await runMermaidDiagrams(win);
    }
    await waitForPageReady(win);
    // preferCSSPageSize + 自定义微米 pageSize，与 HTML @page 对齐；none 边距交给 CSS
    // Chromium 从 tagged 结构树生成 Outline：仅开 generateDocumentOutline 会静默无书签，须同时 generateTaggedPDF
    return await win.webContents.printToPDF({
      printBackground: true,
      pageSize: toElectronPdfPageSize(pageSize),
      preferCSSPageSize: true,
      margins: { marginType: 'none' },
      generateTaggedPDF: true,
      generateDocumentOutline: true,
    });
  } finally {
    await rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
    if (!win.isDestroyed()) win.destroy();
  }
}

export type MdToPdfResult = {
  success: boolean;
  mdPath?: string;
  pdfPath?: string;
  /** 实际写入 PDF 的页尺寸（mm），便于核对「超宽」是否生效 */
  pageSizeMm?: MdPdfPageSizeMm;
  error?: string;
};

/** 读取 MD 文件，输出到本机下载目录（可用 MD_PDF_OUTPUT_DIR 覆盖） */
export async function generateMdPdfFromSource(
  mdFilePath: string,
  layout?: MdPdfLayoutOptions
): Promise<MdToPdfResult> {
  try {
    const { html, pdfPath, hasMermaid, pageSize } = await buildHtmlDocumentFromMdFile(
      mdFilePath,
      app.getPath('downloads'),
      layout
    );
    const rawPdf = await printHtmlToPdf(html, { renderMermaid: hasMermaid, pageSize });
    // Chrome 默认不展开书签侧栏；写入 PageMode=UseOutlines 打开即显示大纲
    const pdfBuffer = await ensurePdfOpensWithOutlinePanel(rawPdf);
    await mkdir(path.dirname(pdfPath), { recursive: true });
    await writeFile(pdfPath, pdfBuffer);
    return { success: true, mdPath: mdFilePath, pdfPath, pageSizeMm: pageSize };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, mdPath: mdFilePath, error: message };
  }
}
