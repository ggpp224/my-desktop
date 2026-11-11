/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { IParsedIntegrationTestAccount } from '../integration-test-account-parse.js';
import {
  deleteIntegrationTestAccount,
  loadIntegrationTestAccounts,
  upsertIntegrationTestAccount,
} from '../integration-test-account-store.js';

function sample(partial: Partial<IParsedIntegrationTestAccount> = {}): IParsedIntegrationTestAccount {
  return {
    testUser: '15210000590',
    testPassword: '800910hF',
    portalBaseUrl: 'https://test-cloud.chanjet.com',
    appCode: 'cc',
    domainName: 'uhqk5xrmfvcn',
    bookCode: '4unrinj4z8',
    envHint: 'test',
    orgName: '企业A',
    bookName: '账套B',
    userName: '用户0590',
    label: '企业A·账套B',
    ...partial,
  };
}

describe('integration-test-account-store upsert', () => {
  it('同身份覆盖更新；空密码清空为免登；可删除', () => {
    const storePath = path.join(mkdtempSync(path.join(tmpdir(), 'adc-acc-')), 'accounts.json');
    const a = upsertIntegrationTestAccount(sample(), storePath);
    assert.equal(a.testPassword, '800910hF');
    assert.equal(loadIntegrationTestAccounts(storePath).length, 1);

    const b = upsertIntegrationTestAccount(sample({ testPassword: '', label: '新标签' }), storePath);
    assert.equal(b.id, a.id);
    assert.equal(b.label, '新标签');
    assert.equal(b.testPassword, '');
    assert.equal(loadIntegrationTestAccounts(storePath).length, 1);

    assert.equal(deleteIntegrationTestAccount(a.id, storePath), true);
    assert.equal(loadIntegrationTestAccounts(storePath).length, 0);
  });
});
