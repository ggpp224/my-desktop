/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCommandEnvelope } from '../normalize.js';

describe('parseCommandEnvelope 全角顿号', () => {
  it('首字符「、」视为强命令 /', () => {
    assert.deepEqual(parseCommandEnvelope('、部署 nova'), {
      isCommand: true,
      spoken: '部署 nova',
    });
  });

  it('仅「、」视为空口令强命令', () => {
    assert.deepEqual(parseCommandEnvelope('、'), {
      isCommand: true,
      spoken: '',
    });
  });

  it('正文中的「、」不触发强命令', () => {
    assert.deepEqual(parseCommandEnvelope('合并、部署'), {
      isCommand: false,
      spoken: '合并、部署',
    });
  });
});
