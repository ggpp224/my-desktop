/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  normalizeLeadingCommandSlash,
  stripSlashCommand,
  toSlashCommand,
} from '../command-hints.js';

describe('normalizeLeadingCommandSlash', () => {
  it('首字符「、」→「/」', () => {
    assert.equal(normalizeLeadingCommandSlash('、部署 nova'), '/部署 nova');
    assert.equal(normalizeLeadingCommandSlash('、'), '/');
  });

  it('非首字符「、」不转换', () => {
    assert.equal(normalizeLeadingCommandSlash('合并、部署'), '合并、部署');
    assert.equal(normalizeLeadingCommandSlash(' /、x'), ' /、x');
  });

  it('已是半角 / 保持不变', () => {
    assert.equal(normalizeLeadingCommandSlash('/开始工作'), '/开始工作');
  });
});

describe('toSlashCommand / stripSlashCommand 兼容「、」', () => {
  it('toSlashCommand 将「、」归一为 /', () => {
    assert.equal(toSlashCommand('、部署 nova'), '/部署 nova');
  });

  it('stripSlashCommand 剥掉「、」前缀', () => {
    assert.equal(stripSlashCommand('、部署 nova'), '部署 nova');
  });
});
