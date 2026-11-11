/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { upsertIntegrationTestAccount } from '../integration-test-account-store.js';
import { applyIntegrationTestAccount } from '../integration-test-tool.js';
import { readEnvFileVars } from '../integration-test-env-write.js';

describe('integration-test-account apply', () => {
  it('将账号写回 .env.test；无本地 env 文件时失败', () => {
    const projectPath = mkdtempSync(path.join(tmpdir(), 'adc-it-apply-'));
    const storePath = path.join(projectPath, 'accounts.json');
    writeFileSync(path.join(projectPath, 'package.json'), '{}');
    writeFileSync(
      path.join(projectPath, '.env.test'),
      'FOO=1\nTEST_USER=old\nPORTAL_BASE_URL=https://test-cloud.chanjet.com\n',
      'utf8'
    );

    const account = upsertIntegrationTestAccount(
      {
        testUser: '15210000590',
        testPassword: '800910hF',
        portalBaseUrl: 'https://other-cloud.example.com',
        appCode: 'cc',
        domainName: 'uhqk5xrmfvcn',
        bookCode: '4unrinj4z8',
        envHint: 'inte',
        orgName: '企业',
        bookName: '账套',
        userName: '用户0590',
        label: '企业·账套',
      },
      storePath
    );

    const missingFile = applyIntegrationTestAccount(account.id, 'pre', { projectPath, storePath });
    assert.equal(missingFile.ok, false);
    if (!missingFile.ok) assert.match(missingFile.error, /\.env\.pre/);

    const ok = applyIntegrationTestAccount(account.id, 'test', { projectPath, storePath });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.equal(ok.fileName, '.env.test');
    assert.match(ok.message, /文本环境=inte/);
    assert.match(ok.message, /有密码/);
    assert.equal(ok.current.testUser, '15210000590');
    assert.equal(ok.current.domainName, 'uhqk5xrmfvcn');
    assert.deepEqual(
      readEnvFileVars(path.join(projectPath, '.env.test'), [
        'TEST_USER',
        'DOMAIN_NAME',
        'BOOK_CODE',
        'TEST_PASSWORD',
        'FOO',
        'PORTAL_BASE_URL',
      ]),
      {
        TEST_USER: '15210000590',
        DOMAIN_NAME: 'uhqk5xrmfvcn',
        BOOK_CODE: '4unrinj4z8',
        TEST_PASSWORD: '800910hF',
        FOO: '1',
        PORTAL_BASE_URL: 'https://test-cloud.chanjet.com',
      }
    );
  });

  it('无密码账号写回显式清空 TEST_PASSWORD', () => {
    const projectPath = mkdtempSync(path.join(tmpdir(), 'adc-it-apply-pwless-'));
    const storePath = path.join(projectPath, 'accounts.json');
    writeFileSync(path.join(projectPath, 'package.json'), '{}');
    writeFileSync(
      path.join(projectPath, '.env.test'),
      'TEST_USER=old\nTEST_PASSWORD=123456\nPORTAL_BASE_URL=https://test-cloud.chanjet.com\n',
      'utf8'
    );

    const account = upsertIntegrationTestAccount(
      {
        testUser: '15210347518',
        testPassword: '',
        portalBaseUrl: 'https://test-cloud.chanjet.com',
        appCode: 'cc',
        domainName: 'uhkb8pgothtb',
        bookCode: 'bn6dmrg3ut',
        envHint: 'test',
        orgName: '散件发货',
        bookName: '好业财散件发货演示账套',
        userName: '用户7518',
        label: '散件发货·好业财散件发货演示账套',
      },
      storePath
    );

    const ok = applyIntegrationTestAccount(account.id, 'test', { projectPath, storePath });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.match(ok.message, /无密免登/);
    assert.deepEqual(
      readEnvFileVars(path.join(projectPath, '.env.test'), ['TEST_USER', 'TEST_PASSWORD', 'DOMAIN_NAME', 'BOOK_CODE']),
      {
        TEST_USER: '15210347518',
        TEST_PASSWORD: '',
        DOMAIN_NAME: 'uhkb8pgothtb',
        BOOK_CODE: 'bn6dmrg3ut',
      }
    );
  });
});
