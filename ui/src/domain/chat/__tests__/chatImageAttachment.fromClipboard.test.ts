/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildUserMessageForLlm,
  CHAT_IMAGE_EMPTY_TEXT_PLACEHOLDER,
  CHAT_IMAGE_MAX_COUNT,
  extractImagesFromClipboardItems,
  isImageMime,
  mergeChatImageAttachments,
  toChatImageWirePayloads,
  type ChatImageAttachment,
} from '../chatImageAttachment.js';

function stubAttachment(id: string): ChatImageAttachment {
  return {
    id,
    mimeType: 'image/png',
    base64: 'AAAA',
    dataUrl: 'data:image/png;base64,AAAA',
    byteLength: 3,
  };
}

describe('chatImageAttachment', () => {
  it('isImageMime 识别 image/*', () => {
    assert.equal(isImageMime('image/png'), true);
    assert.equal(isImageMime('IMAGE/JPEG'), true);
    assert.equal(isImageMime('text/plain'), false);
    assert.equal(isImageMime(''), false);
    assert.equal(isImageMime(null), false);
  });

  it('buildUserMessageForLlm：有文案保留；纯图用占位句', () => {
    assert.equal(buildUserMessageForLlm('  hello  ', true), 'hello');
    assert.equal(buildUserMessageForLlm('  ', true), CHAT_IMAGE_EMPTY_TEXT_PLACEHOLDER);
    assert.equal(buildUserMessageForLlm('', false), '');
  });

  it('toChatImageWirePayloads 只暴露 mimeType + base64', () => {
    const wire = toChatImageWirePayloads([stubAttachment('a')]);
    assert.deepEqual(wire, [{ mimeType: 'image/png', base64: 'AAAA' }]);
  });

  it('mergeChatImageAttachments 遵守数量上限', () => {
    const current = [stubAttachment('1'), stubAttachment('2'), stubAttachment('3')];
    const incoming = [stubAttachment('4'), stubAttachment('5')];
    const merged = mergeChatImageAttachments(current, incoming, CHAT_IMAGE_MAX_COUNT);
    assert.equal(merged.added, 1);
    assert.equal(merged.next.length, 4);
    assert.equal(merged.next[3]?.id, '4');
    assert.match(merged.skippedReason ?? '', /最多附带/);
  });

  it('extractImagesFromClipboardItems 从 kind=file 提取', async () => {
    const png = new File([Uint8Array.from([1, 2, 3])], 'a.png', { type: 'image/png' });
    const files = await extractImagesFromClipboardItems([
      { type: 'text/plain', kind: 'string' },
      { type: 'image/png', kind: 'file', getAsFile: () => png },
    ]);
    assert.equal(files.length, 1);
    assert.equal(files[0]?.type, 'image/png');
  });

  it('extractImagesFromClipboardItems 支持 ClipboardItem.getType', async () => {
    const blob = new Blob([Uint8Array.from([9, 8, 7])], { type: 'image/jpeg' });
    const files = await extractImagesFromClipboardItems([
      {
        type: 'image/jpeg',
        getType: async () => blob,
      },
    ]);
    assert.equal(files.length, 1);
    assert.equal(files[0]?.type, 'image/jpeg');
  });
});
