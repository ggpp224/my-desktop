/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  integrationTestEnvFileName,
  readEnvFileVars,
  upsertEnvFileVars,
} from '../integration-test-env-write.js';

describe('integration-test-env-write upsert', () => {
  it('更新已有 key、追加缺失 key，不破坏无关行', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'adc-env-'));
    const file = path.join(dir, '.env.test');
    writeFileSync(
      file,
      '# comment\nPORTAL_BASE_URL=https://old.example.com\nFOO=keep\nTEST_USER=old\n',
      'utf8'
    );
    const r = upsertEnvFileVars(file, {
      PORTAL_BASE_URL: 'https://test-cloud.chanjet.com',
      DOMAIN_NAME: 'uhqk5xrmfvcn',
      BOOK_CODE: '4unrinj4z8',
      TEST_USER: '15210000590',
      TEST_PASSWORD: '800910hF',
      TENANT_ID: 'uhqk5xrmfvcn',
      APP_CODE: 'cc',
    });
    assert.equal(r.ok, true);
    const text = readFileSync(file, 'utf8');
    assert.match(text, /# comment/);
    assert.match(text, /^FOO=keep$/m);
    assert.deepEqual(readEnvFileVars(file, ['PORTAL_BASE_URL', 'TEST_USER', 'DOMAIN_NAME', 'TEST_PASSWORD', 'FOO']), {
      PORTAL_BASE_URL: 'https://test-cloud.chanjet.com',
      TEST_USER: '15210000590',
      DOMAIN_NAME: 'uhqk5xrmfvcn',
      TEST_PASSWORD: '800910hF',
      FOO: 'keep',
    });
  });

  it('文件不存在时返回错误', () => {
    const r = upsertEnvFileVars(path.join(tmpdir(), 'missing-env-xyz.env'), { A: '1' });
    assert.equal(r.ok, false);
  });

  it('env id 映射文件名', () => {
    assert.equal(integrationTestEnvFileName(''), '.env');
    assert.equal(integrationTestEnvFileName('inte'), '.env.inte');
  });
});
