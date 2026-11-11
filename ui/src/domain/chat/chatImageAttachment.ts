/* AI 生成 By Peng.Guo */

export const CHAT_IMAGE_MAX_COUNT = 4;
export const CHAT_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const CHAT_IMAGE_EMPTY_TEXT_PLACEHOLDER = '请查看这张图片。';

export type ChatImageAttachment = {
  id: string;
  mimeType: string;
  /** 纯 base64（无 data: 前缀），供 Ollama / Gemini API */
  base64: string;
  dataUrl: string;
  name?: string;
  byteLength: number;
};

export type ChatImageWirePayload = {
  mimeType: string;
  base64: string;
};

/** 剪贴板条目的最小可读形状（DataTransferItem / ClipboardItem 共用） */
export type ClipboardImageSourceItem = {
  type: string;
  kind?: string;
  getAsFile?: () => File | null;
  getType?: (type: string) => Promise<Blob>;
};

export function isImageMime(mime: string | undefined | null): boolean {
  const t = (mime ?? '').trim().toLowerCase();
  return t.startsWith('image/');
}

export function buildUserMessageForLlm(text: string, hasImages: boolean): string {
  const trimmed = (text ?? '').trim();
  if (trimmed) return trimmed;
  if (hasImages) return CHAT_IMAGE_EMPTY_TEXT_PLACEHOLDER;
  return '';
}

export function toChatImageWirePayloads(attachments: ChatImageAttachment[]): ChatImageWirePayload[] {
  return attachments.map((a) => ({ mimeType: a.mimeType, base64: a.base64 }));
}

function makeId(): string {
  return `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('读取图片失败'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = /^data:([^;,]+);base64,(.+)$/i.exec(dataUrl);
  if (!m) return null;
  return { mimeType: m[1].trim().toLowerCase(), base64: m[2] };
}

export type FileToAttachmentResult =
  | { ok: true; attachment: ChatImageAttachment }
  | { ok: false; error: string };

export async function fileToChatImageAttachment(
  file: File | Blob,
  opts?: { name?: string; id?: string }
): Promise<FileToAttachmentResult> {
  const mimeType = ((file as File).type || 'application/octet-stream').trim().toLowerCase();
  if (!isImageMime(mimeType)) {
    return { ok: false, error: `不支持的类型：${mimeType || 'unknown'}` };
  }
  const byteLength = file.size;
  if (byteLength <= 0) {
    return { ok: false, error: '图片内容为空' };
  }
  if (byteLength > CHAT_IMAGE_MAX_BYTES) {
    return { ok: false, error: `图片超过 ${Math.floor(CHAT_IMAGE_MAX_BYTES / (1024 * 1024))}MB 上限` };
  }
  const dataUrl = await readFileAsDataUrl(file);
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) {
    return { ok: false, error: '无法解析图片数据' };
  }
  const name =
    opts?.name ??
    (typeof (file as File).name === 'string' && (file as File).name ? (file as File).name : undefined);
  return {
    ok: true,
    attachment: {
      id: opts?.id ?? makeId(),
      mimeType: parsed.mimeType || mimeType,
      base64: parsed.base64,
      dataUrl,
      name,
      byteLength,
    },
  };
}

export type MergeAttachmentsResult = {
  next: ChatImageAttachment[];
  added: number;
  skippedReason?: string;
};

/** 追加附件，遵守数量上限；已满则不再添加 */
export function mergeChatImageAttachments(
  current: ChatImageAttachment[],
  incoming: ChatImageAttachment[],
  maxCount = CHAT_IMAGE_MAX_COUNT
): MergeAttachmentsResult {
  if (incoming.length === 0) return { next: current, added: 0 };
  const room = Math.max(0, maxCount - current.length);
  if (room <= 0) {
    return { next: current, added: 0, skippedReason: `最多附带 ${maxCount} 张图片` };
  }
  const slice = incoming.slice(0, room);
  const next = [...current, ...slice];
  const skipped = incoming.length > room;
  return {
    next,
    added: slice.length,
    ...(skipped ? { skippedReason: `最多附带 ${maxCount} 张图片，已忽略多余图片` } : {}),
  };
}

/**
 * 从 DataTransferItemList / 类 ClipboardItem 列表提取图片 File。
 * 优先 kind=file 的 image/*；若无 file，则尝试 getType(image/*)。
 */
export async function extractImagesFromClipboardItems(
  items: ArrayLike<ClipboardImageSourceItem>
): Promise<File[]> {
  const files: File[] = [];
  const list = Array.from(items);

  for (const item of list) {
    const type = (item.type ?? '').toLowerCase();
    if (!isImageMime(type)) continue;
    if (item.kind === 'file' && typeof item.getAsFile === 'function') {
      const f = item.getAsFile();
      if (f) files.push(f);
      continue;
    }
    if (typeof item.getType === 'function') {
      try {
        const blob = await item.getType(type);
        const name = `clipboard.${type.split('/')[1] || 'png'}`;
        files.push(new File([blob], name, { type }));
      } catch {
        /* ignore single item failure */
      }
    }
  }

  if (files.length > 0) return files;

  // ClipboardItem 可能 type 列表与 getType 分开：再扫一遍仅有 getType 的项
  for (const item of list) {
    if (typeof item.getType !== 'function') continue;
    const type = (item.type ?? '').toLowerCase();
    if (!isImageMime(type)) continue;
    if (files.some((f) => f.type === type)) continue;
    try {
      const blob = await item.getType(type);
      files.push(new File([blob], `clipboard.${type.split('/')[1] || 'png'}`, { type }));
    } catch {
      /* ignore */
    }
  }

  return files;
}
