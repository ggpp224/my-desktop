/* AI 生成 By Peng.Guo */
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from 'marked';
import hljs from 'highlight.js';

const require = createRequire(import.meta.url);

/** 本地图片扩展名 → MIME（用于嵌入 PDF 预览 HTML） */
const IMAGE_MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
};

function isNonLocalImageHref(href: string): boolean {
  return /^(https?:|data:|blob:|mailto:|#)/i.test(href.trim());
}

function decodeHrefPath(href: string): string {
  try {
    return decodeURIComponent(href);
  } catch {
    return href;
  }
}

/**
 * 将 Markdown 中的本地图片 href 解析为绝对路径。
 * 相对路径相对 `baseDir`（通常为 .md 所在目录）；远程 / data URI 返回 null。
 */
export function resolveLocalImagePath(href: string, baseDir: string): string | null {
  const trimmed = (href ?? '').trim();
  if (!trimmed || isNonLocalImageHref(trimmed)) return null;

  if (/^file:/i.test(trimmed)) {
    try {
      return path.normalize(fileURLToPath(trimmed));
    } catch {
      return null;
    }
  }

  const decoded = decodeHrefPath(trimmed);
  if (path.isAbsolute(decoded)) return path.normalize(decoded);
  return path.normalize(path.resolve(baseDir, decoded));
}

/** 将本地图片读入为 data URI；找不到文件或不支持时返回原 href */
export function embedLocalImageAsDataUri(href: string, baseDir: string): string {
  const trimmed = (href ?? '').trim();
  if (!trimmed) return trimmed;
  if (isNonLocalImageHref(trimmed)) return trimmed;

  const filePath = resolveLocalImagePath(trimmed, baseDir);
  if (!filePath || !existsSync(filePath)) return trimmed;

  const ext = path.extname(filePath).toLowerCase();
  const mime = IMAGE_MIME_BY_EXT[ext];
  if (!mime) return pathToFileURL(filePath).href;

  try {
    const buf = readFileSync(filePath);
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return trimmed;
  }
}

/**
 * 将 HTML 中本地 `<img src>` 改为 data URI。
 * PDF 预览写在临时目录，相对路径必须相对 .md 所在目录解析，否则图片丢失。
 */
export function rewriteLocalImageSrcsInHtml(html: string, baseDir: string): string {
  if (!baseDir) return html;
  return html.replace(
    /(<img\b[^>]*?\bsrc\s*=\s*)(["'])([^"']*)\2/gi,
    (_match, prefix: string, quote: string, src: string) => {
      const embedded = embedLocalImageAsDataUri(src, baseDir);
      // data URI 无引号；其余路径仍做属性转义
      const safe =
        embedded.startsWith('data:') || embedded.startsWith('file:')
          ? embedded
          : escapeHtml(embedded);
      return `${prefix}${quote}${safe}${quote}`;
    }
  );
}

const GITHUB_MD_CSS = readFileSync(
  require.resolve('github-markdown-css/github-markdown.css'),
  'utf8'
);
/** atom-one-light：关键字/字符串对比度高于 github 浅色主题，PDF 更易扫读 */
const HLJS_CSS = readFileSync(
  require.resolve('highlight.js/styles/atom-one-light.min.css'),
  'utf8'
);

/** 自动高亮时限定语言，避免无关语法抢走匹配 */
const HLJS_AUTO_LANGUAGES = [
  'sql',
  'pgsql',
  'typescript',
  'javascript',
  'tsx',
  'jsx',
  'json',
  'xml',
  'html',
  'css',
  'scss',
  'bash',
  'shell',
  'python',
  'java',
  'go',
  'rust',
  'yaml',
  'markdown',
] as const;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 识别 Mermaid 图（含 flowchart TB、subgraph 等） */
export function isMermaidDiagramSource(text: string, lang?: string): boolean {
  const normalizedLang = (lang ?? '').trim().toLowerCase();
  if (normalizedLang === 'mermaid') return true;
  const head = text.trim().split('\n')[0]?.trim() ?? '';
  return /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram-v2|stateDiagram|erDiagram|gantt|pie|gitGraph|mindmap|timeline|C4Context|block-beta)\b/i.test(
    head
  );
}

/** criteria / 过滤表达式等无语言标记时，按 SQL 系高亮可读性更好 */
export function looksLikeSqlCriteria(text: string): boolean {
  const sample = text.slice(0, 4000);
  const keywordHits = (
    sample.match(/\b(is\s+null|is\s+not\s+null|not\s+like|like|and|or|in\s*\(|exists|between|select|where|from)\b/gi) ??
    []
  ).length;
  const metaHeader = /^\s*#\s*(仓库|文件|路径|repo|file|path)\b/im.test(sample);
  return keywordHits >= 2 || (metaHeader && /\b(like|null|and|or)\b/i.test(sample));
}

/** ```text / plain 等无语法信息，应继续按正文推断，不能当成最终语言 */
const PLAINTEXT_FENCE_ALIASES = new Set([
  'text',
  'txt',
  'plain',
  'plaintext',
  'none',
  'raw',
  'output',
  'console',
]);

export function resolveCodeFenceLanguage(lang: string | undefined, text: string): string | undefined {
  const raw = (lang ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const explicit = raw && !PLAINTEXT_FENCE_ALIASES.has(raw) ? raw : '';
  if (explicit && hljs.getLanguage(explicit)) return explicit;
  if (looksLikeSqlCriteria(text)) return 'pgsql';
  return undefined;
}

function isSqlFamilyLanguage(language: string | undefined): boolean {
  return language === 'sql' || language === 'pgsql' || language === 'postgres' || language === 'postgresql';
}

/**
 * Electron printToPDF 常把 stylesheet 颜色压成黑字；token 上写死 inline style 才能稳定进 PDF。
 * class 仍保留，便于预览页与测试断言。
 */
const HLJS_INLINE_STYLE_BY_CLASS: Record<string, string> = {
  'hljs-comment': 'color:#6a737d;font-style:italic',
  'hljs-quote': 'color:#6a737d;font-style:italic',
  'hljs-keyword': 'color:#a626a4;font-weight:600',
  'hljs-selector-tag': 'color:#a626a4;font-weight:600',
  'hljs-doctag': 'color:#a626a4;font-weight:600',
  'hljs-string': 'color:#22863a',
  'hljs-regexp': 'color:#22863a',
  'hljs-addition': 'color:#22863a',
  'hljs-number': 'color:#005cc5',
  'hljs-literal': 'color:#005cc5',
  'hljs-built_in': 'color:#005cc5',
  'hljs-type': 'color:#6f42c1',
  'hljs-title': 'color:#6f42c1',
  'hljs-section': 'color:#6f42c1',
  'hljs-name': 'color:#e45649',
  'hljs-attr': 'color:#e36209',
  'hljs-attribute': 'color:#e36209',
  'hljs-variable': 'color:#e36209',
  'hljs-template-variable': 'color:#e36209',
  'hljs-meta': 'color:#e36209',
  'hljs-symbol': 'color:#4078f2',
  'hljs-bullet': 'color:#4078f2',
  'hljs-link': 'color:#4078f2',
  'hljs-operator': 'color:#24292f',
  'hljs-punctuation': 'color:#24292f',
  'hljs-subst': 'color:#24292f',
};

export function applyHljsInlineStyles(highlightedHtml: string): string {
  return highlightedHtml.replace(/<span\s+class="([^"]*)"([^>]*)>/g, (full, classNames: string, rest: string) => {
    if (/\sstyle\s*=/.test(rest)) return full;
    const styles = classNames
      .split(/\s+/)
      .map((name) => HLJS_INLINE_STYLE_BY_CLASS[name])
      .filter(Boolean);
    if (styles.length === 0) return full;
    // 后者覆盖前者中的同名属性（如 color）
    return `<span class="${classNames}" style="${styles.join(';')}"${rest}>`;
  });
}

/**
 * 对代码围栏做语法高亮。
 * SQL 系中 `# ...` 元信息行不是注释，会先占位再还原为 hljs-comment，避免整段发黑。
 */
export function highlightCodeFence(
  text: string,
  lang?: string
): { html: string; language: string } {
  const resolved = resolveCodeFenceLanguage(lang, text);
  const sqlFamily = isSqlFamilyLanguage(resolved);

  const hashLines: string[] = [];
  let work = text;
  if (sqlFamily) {
    work = text.replace(/^[^\n]*$/gm, (line) => {
      if (!/^\s*#/.test(line)) return line;
      const idx = hashLines.length;
      hashLines.push(line);
      return `__HASH_COMMENT_${idx}__`;
    });
  }

  let language: string;
  let highlighted: string;
  if (resolved) {
    language = resolved;
    highlighted = hljs.highlight(work, { language, ignoreIllegals: true }).value;
  } else {
    const auto = hljs.highlightAuto(work, [...HLJS_AUTO_LANGUAGES]);
    language = auto.language ?? 'plaintext';
    highlighted = auto.value;
  }

  if (hashLines.length > 0) {
    highlighted = highlighted.replace(/__HASH_COMMENT_(\d+)__/g, (_m, index: string) => {
      const line = hashLines[Number(index)] ?? '';
      return `<span class="hljs-comment">${escapeHtml(line)}</span>`;
    });
  }

  return { html: applyHljsInlineStyles(highlighted), language };
}

const MERMAID_CSS = `
.mermaid-svg-wrap {
  margin: 16px 0;
  text-align: center;
  overflow-x: auto;
}
.mermaid-svg-wrap svg {
  max-width: 100%;
  height: auto;
}
pre.mermaid-error {
  color: #cf222e;
  background: #fff8f8;
  border: 1px solid #ff8182;
  border-radius: 6px;
  padding: 12px;
  white-space: pre-wrap;
  font-size: 12px;
}
`;

/** 内容页尺寸（mm）；屏读宽表可调宽，默认 A4 */
export type MdPdfPageSizeMm = {
  widthMm: number;
  heightMm: number;
};

export type MdPdfLayoutOptions = {
  /** 内容页宽度（mm）；未传则 210（A4） */
  contentWidthMm?: number;
  /** 内容页高度（mm）；未传则按 A 系列比例 √2 */
  contentHeightMm?: number;
};

export const MD_PDF_WIDTH_PRESETS = {
  a4: { id: 'a4', label: 'A4（210mm）', widthMm: 210, heightMm: 297 },
  wide: { id: 'wide', label: '宽（297mm）', widthMm: 297, heightMm: 420 },
  ultra: { id: 'ultra', label: '超宽（420mm）', widthMm: 420, heightMm: 594 },
} as const;

export type MdPdfWidthPresetId = keyof typeof MD_PDF_WIDTH_PRESETS;

const MD_PDF_WIDTH_MM_MIN = 120;
const MD_PDF_WIDTH_MM_MAX = 800;
const MD_PDF_HEIGHT_MM_MIN = 120;
const MD_PDF_HEIGHT_MM_MAX = 1200;

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 解析屏读/打印用的 PDF 页尺寸；宽表场景可加大 widthMm */
export function resolveMdPdfPageSize(options?: MdPdfLayoutOptions): MdPdfPageSizeMm {
  const rawWidth = options?.contentWidthMm;
  const widthMm = clampNumber(
    typeof rawWidth === 'number' && Number.isFinite(rawWidth) ? rawWidth : 210,
    MD_PDF_WIDTH_MM_MIN,
    MD_PDF_WIDTH_MM_MAX
  );
  const rawHeight = options?.contentHeightMm;
  const heightMm = clampNumber(
    typeof rawHeight === 'number' && Number.isFinite(rawHeight)
      ? rawHeight
      : Math.round(widthMm * Math.SQRT2),
    MD_PDF_HEIGHT_MM_MIN,
    MD_PDF_HEIGHT_MM_MAX
  );
  return { widthMm, heightMm };
}

/** Electron printToPDF 自定义 pageSize（微米） */
export function toElectronPdfPageSize(pageSize: MdPdfPageSizeMm): { width: number; height: number } {
  return {
    width: Math.round(pageSize.widthMm * 1000),
    height: Math.round(pageSize.heightMm * 1000),
  };
}

function buildGitlabExtraCss(pageSize: MdPdfPageSizeMm): string {
  return `
/* 按可配置内容宽度排版（默认 A4）；屏读宽表可加大 widthMm，避免表格挤成竖条 */
@page {
  size: ${pageSize.widthMm}mm ${pageSize.heightMm}mm;
  margin: 12mm;
}
html, body, .markdown-body {
  color-scheme: light;
}
html, body {
  width: 100%;
  max-width: 100%;
  overflow-x: hidden;
}
body {
  margin: 0;
  padding: 12px;
  background: #fff;
  /* 优先系统常见中文字体，避免 PDF 中文方框/乱码 */
  font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC",
    "Source Han Sans SC", "WenQuanYi Micro Hei", system-ui, -apple-system, sans-serif;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  box-sizing: border-box;
}
.gitlab-markdown-body {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  margin: 0 auto;
  background: #fff;
  color: #24292f;
  border: 1px solid #d8dee4;
  border-radius: 8px;
  padding: 12px 14px;
  font-size: 13px;
  line-height: 1.6;
  font-family: inherit;
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  overflow-x: hidden;
}
.gitlab-markdown-body.markdown-body h1,
.gitlab-markdown-body.markdown-body h2,
.gitlab-markdown-body.markdown-body h3,
.gitlab-markdown-body.markdown-body h4,
.gitlab-markdown-body.markdown-body h5,
.gitlab-markdown-body.markdown-body h6 {
  color: #24292f;
  border-bottom-color: #d0d7de;
  /* 避免标题孤立落在页底；Electron Outline 依赖真实 h1–h6 */
  break-after: avoid;
  page-break-after: avoid;
  break-inside: avoid;
  page-break-inside: avoid;
}
.gitlab-markdown-body.markdown-body table {
  display: table;
  /* PDF 无横向滚动：锁在页宽内，单元格内断行而不是裁切 */
  width: 100% !important;
  max-width: 100% !important;
  overflow: hidden !important;
  border-collapse: collapse;
  table-layout: fixed !important;
}
.gitlab-markdown-body.markdown-body table th,
.gitlab-markdown-body.markdown-body table td {
  border: 1px solid #d0d7de;
  padding: 5px 8px;
  vertical-align: top;
  /* max-width:0 + fixed layout：强制列宽受表格约束，长串才能断行 */
  max-width: 0;
  white-space: normal !important;
  overflow-wrap: anywhere !important;
  word-break: break-word !important;
  word-wrap: break-word !important;
  line-break: anywhere;
  overflow: hidden;
}
/* 表格内联 code：无空格长串（路径/表达式）也要断行，不能 nowrap/截断 */
.gitlab-markdown-body.markdown-body table td code,
.gitlab-markdown-body.markdown-body table th code,
.gitlab-markdown-body.markdown-body table td tt,
.gitlab-markdown-body.markdown-body table th tt {
  display: inline;
  white-space: pre-wrap !important;
  overflow-wrap: anywhere !important;
  word-break: break-word !important;
  word-wrap: break-word !important;
  line-break: anywhere;
}
.gitlab-markdown-body.markdown-body table tr:nth-child(2n) {
  background-color: #f6f8fa;
}
.gitlab-markdown-body.markdown-body pre {
  background: #f6f8fa;
  border: 1px solid #d8dee4;
  border-radius: 6px;
  padding: 12px;
  /* PDF 无嵌套滚动：长行自动换行，避免画出不可拖动的假滚动条 */
  overflow: visible;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
  color: #24292f;
}
.gitlab-markdown-body.markdown-body code {
  font-size: 0.9em;
}
/* 压过 github-markdown-css 的 pre>code { white-space: pre } */
.gitlab-markdown-body.markdown-body pre > code,
.gitlab-markdown-body.markdown-body pre code,
.gitlab-markdown-body.markdown-body pre tt {
  white-space: pre-wrap !important;
  overflow-wrap: anywhere;
  word-break: break-word;
}
/* PDF/打印：提高 token 对比度，并压过 github-markdown 的 pre color 继承 */
.gitlab-markdown-body pre code.hljs {
  display: block;
  padding: 0;
  background: transparent;
  color: #24292f;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.gitlab-markdown-body .hljs-comment,
.gitlab-markdown-body .hljs-quote {
  color: #6a737d;
  font-style: italic;
}
.gitlab-markdown-body .hljs-keyword,
.gitlab-markdown-body .hljs-selector-tag,
.gitlab-markdown-body .hljs-doctag {
  color: #a626a4;
  font-weight: 600;
}
.gitlab-markdown-body .hljs-string,
.gitlab-markdown-body .hljs-regexp,
.gitlab-markdown-body .hljs-addition {
  color: #22863a;
}
.gitlab-markdown-body .hljs-number,
.gitlab-markdown-body .hljs-literal,
.gitlab-markdown-body .hljs-built_in {
  color: #005cc5;
}
.gitlab-markdown-body .hljs-type,
.gitlab-markdown-body .hljs-title,
.gitlab-markdown-body .hljs-title.function_,
.gitlab-markdown-body .hljs-title.class_ {
  color: #6f42c1;
}
.gitlab-markdown-body .hljs-attr,
.gitlab-markdown-body .hljs-attribute,
.gitlab-markdown-body .hljs-variable,
.gitlab-markdown-body .hljs-template-variable,
.gitlab-markdown-body .hljs-meta {
  color: #e36209;
}
.gitlab-markdown-body .hljs-operator,
.gitlab-markdown-body .hljs-punctuation,
.gitlab-markdown-body .hljs-subst {
  color: #24292f;
}
@media print {
  body { padding: 0; margin: 0; }
  .gitlab-markdown-body {
    border: none;
    border-radius: 0;
    padding: 0;
    max-width: 100%;
    width: 100%;
  }
  body, .gitlab-markdown-body, .gitlab-markdown-body * {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
}
`;
}

marked.setOptions({ gfm: true, breaks: true });
marked.use({
  renderer: {
    code({ text, lang }: { text: string; lang?: string }) {
      if (isMermaidDiagramSource(text, lang)) {
        // 不用 class="mermaid"，避免 mermaid.min.js 在脚本加载时自动渲染导致 textContent 变成 CSS/SVG
        const encoded = encodeURIComponent(text.trim());
        return `<pre class="md-mermaid-pending" data-diagram="${encoded}"></pre>`;
      }
      const { html: highlighted, language } = highlightCodeFence(text, lang);
      const cls =
        language && language !== 'plaintext' ? `hljs language-${language}` : 'hljs';
      return `<pre><code class="${cls}">${highlighted}</code></pre>`;
    },
  },
});

/** Electron 预览页加载的 Mermaid 浏览器单文件包（非 mermaid.core.mjs，避免裸 import） */
export function getMermaidMinJsPath(): string {
  return require.resolve('mermaid/dist/mermaid.min.js');
}

export function markdownContainsMermaid(markdown: string): boolean {
  const fenceRe = /```([^\n`]*)\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(markdown)) !== null) {
    const info = match[1]?.trim();
    const body = match[2] ?? '';
    if (isMermaidDiagramSource(body, info)) return true;
  }
  return false;
}

/** 展开 `~` / `~/...`，其余路径原样返回 */
export function expandUserPath(filePath: string): string {
  const trimmed = filePath.trim();
  if (trimmed === '~') return homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(homedir(), trimmed.slice(2));
  }
  return trimmed;
}

/** 本机下载目录；`MD_PDF_OUTPUT_DIR` 可覆盖，`fallbackDir` 供 Electron `app.getPath('downloads')` */
export function resolvePdfOutputDir(fallbackDir?: string): string {
  const fromEnv = (process.env.MD_PDF_OUTPUT_DIR ?? '').trim();
  if (fromEnv) return path.resolve(expandUserPath(fromEnv));
  const fallback = (fallbackDir ?? '').trim();
  if (fallback) return path.resolve(expandUserPath(fallback));
  return path.join(homedir(), 'Downloads');
}

export function resolvePdfOutputPath(mdFilePath: string, fallbackDir?: string): string {
  const parsed = path.parse(mdFilePath);
  return path.join(resolvePdfOutputDir(fallbackDir), `${parsed.name}.pdf`);
}

export async function readMarkdownFromFile(filePath: string): Promise<string> {
  const normalized = path.resolve(filePath);
  if (!normalized.toLowerCase().endsWith('.md')) {
    throw new Error('仅支持 .md 文件');
  }
  return readFile(normalized, 'utf8');
}

/**
 * 在「非空白、非实体」长串中每隔 chunkSize 插入 <wbr>，
 * 帮助 Chromium printToPDF 在表格单元格内断行（仅 CSS 时仍可能裁切）。
 */
export function insertSoftBreaksInPlainText(text: string, chunkSize = 8): string {
  const size = Math.max(4, chunkSize);
  return text.replace(/(&[a-zA-Z]+;|&#\d+;|&#x[0-9a-fA-F]+;)|([^\s&<]{1,})/g, (match, entity: string, run: string) => {
    if (entity) return entity;
    if (!run || run.length <= size) return run ?? match;
    const parts: string[] = [];
    for (let i = 0; i < run.length; i += size) {
      parts.push(run.slice(i, i + size));
    }
    return parts.join('<wbr>');
  });
}

/** 仅处理 th/td 内文本与 <code>/<tt> 文本，插入软换行点 */
export function injectTableCellSoftBreaks(html: string): string {
  return html.replace(/<(td|th)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (_full, tag: string, attrs: string, inner: string) => {
    const next = inner.replace(/<(code|tt)(\b[^>]*)>([\s\S]*?)<\/\1>/gi, (_m, codeTag: string, codeAttrs: string, codeInner: string) => {
      return `<${codeTag}${codeAttrs}>${insertSoftBreaksInPlainText(codeInner)}</${codeTag}>`;
    });
    // 无标签的纯文本单元格
    const withPlain =
      /<[a-z]/i.test(next) ? next : insertSoftBreaksInPlainText(next);
    return `<${tag}${attrs}>${withPlain}</${tag}>`;
  });
}

/** PDF Outline 条目：对应 Markdown 多级标题，供阅读器侧边栏展开/跳转 */
export type MdPdfOutlineItem = {
  level: number;
  text: string;
};

/**
 * 从 Markdown 提取多级标题大纲（忽略围栏代码块内的 `#`）。
 * Electron 需同时开启 `generateDocumentOutline` + `generateTaggedPDF`，
 * 才会从渲染后的 h1–h6 写入标准 PDF Outline；本函数用于契约校验与测试断言。
 */
export function extractMarkdownHeadingOutline(markdown: string): MdPdfOutlineItem[] {
  const items: MdPdfOutlineItem[] = [];
  let inFence = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const level = match[1].length;
    const text = match[2].replace(/\s+#+\s*$/, '').trim();
    if (!text) continue;
    items.push({ level, text });
  }
  return items;
}

/** 将 Markdown 转为带 GitLab/GitHub 表格样式的完整 HTML 文档 */
export function buildGitlabStyleHtmlDocument(
  markdown: string,
  title?: string,
  options?: MdPdfLayoutOptions & { baseDir?: string }
): string {
  const rawBody = marked.parse(markdown) as string;
  const baseDir = (options?.baseDir ?? '').trim();
  const withImages = baseDir ? rewriteLocalImageSrcsInHtml(rawBody, baseDir) : rawBody;
  const bodyHtml = injectTableCellSoftBreaks(withImages);
  const safeTitle = (title ?? 'Markdown').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const pageSize = resolveMdPdfPageSize(options);
  const gitlabExtraCss = buildGitlabExtraCss(pageSize);
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <style>${GITHUB_MD_CSS}</style>
  <style>${HLJS_CSS}</style>
  <style>${MERMAID_CSS}</style>
  <style>${gitlabExtraCss}</style>
</head>
<body>
  <article class="markdown-body gitlab-markdown-body">${bodyHtml}</article>
</body>
</html>`;
}

export async function buildHtmlDocumentFromMdFile(
  mdFilePath: string,
  fallbackDir?: string,
  layout?: MdPdfLayoutOptions
): Promise<{ html: string; pdfPath: string; hasMermaid: boolean; pageSize: MdPdfPageSizeMm }> {
  const normalized = path.resolve(mdFilePath);
  const md = await readMarkdownFromFile(normalized);
  const title = path.basename(normalized, path.extname(normalized));
  const pageSize = resolveMdPdfPageSize(layout);
  const html = buildGitlabStyleHtmlDocument(md, title, {
    baseDir: path.dirname(normalized),
    contentWidthMm: pageSize.widthMm,
    contentHeightMm: pageSize.heightMm,
  });
  const pdfPath = resolvePdfOutputPath(normalized, fallbackDir);
  return { html, pdfPath, hasMermaid: markdownContainsMermaid(md), pageSize };
}
