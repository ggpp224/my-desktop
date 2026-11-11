/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readZipEntry } from '../zip-entry-reader.js';
import { buildZip } from './zip-fixture.js';

describe('zip-entry-reader extract', () => {
  it('读取 deflate 与 stored 条目', () => {
    const zip = buildZip([
      { name: 'a.json', content: '{"a":1}', method: 'deflate' },
      { name: '目录/b.txt', content: '中文内容', method: 'stored' },
    ]);
    assert.equal(readZipEntry(zip, 'a.json')?.toString('utf8'), '{"a":1}');
    assert.equal(readZipEntry(zip, '目录/b.txt')?.toString('utf8'), '中文内容');
  });

  it('条目不存在返回 null', () => {
    assert.equal(readZipEntry(buildZip([{ name: 'a.json', content: '{}' }]), 'missing.json'), null);
  });

  it('非 zip 数据抛错', () => {
    assert.throws(() => readZipEntry(Buffer.from('not a zip file at all, definitely'), 'a.json'), /不是合法的 zip/);
  });
});
