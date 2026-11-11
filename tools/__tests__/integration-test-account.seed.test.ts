/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { deleteIntegrationTestAccount, loadIntegrationTestAccounts } from '../integration-test-account-store.js';
import { getIntegrationTestAccounts, seedCurrentEnvAccountIntoStore } from '../integration-test-tool.js';

describe('integration-test-account seed current env', () => {
  it('首次拉取时把当前 env 身份加入列表；删除后不再自动 seed', () => {
    const projectPath = mkdtempSync(path.join(tmpdir(), 'adc-it-seed-'));
    const storePath = path.join(projectPath, 'accounts.json');
    writeFileSync(path.join(projectPath, 'package.json'), '{}');
    writeFileSync(
      path.join(projectPath, '.env.inte'),
      [
        '# 企业：测试租户-数字供应链-测试项目-花脸猫集测环境（org-id 1）',
        '# 账套：测试账套-数字供应链-测试项目-春天里的小兔子(分开)（book-id 2）',
        '# 账号：15911200000（数字供应链-姜鑫-我是小花猫）· 好业财专业版',
        'PORTAL_BASE_URL=https://inte-cloud.chanjet.com',
        'APP_CODE=cc',
        'DOMAIN_NAME=uhwr78vnst8x',
        'BOOK_CODE=3axr8fvxct',
        'TEST_USER=15911200000',
        'TEST_PASSWORD=123456',
        '',
      ].join('\n'),
      'utf8'
    );

    const seeded = seedCurrentEnvAccountIntoStore('inte', { projectPath, storePath });
    assert.ok(seeded);
    assert.equal(
      seeded!.label,
      '测试租户-数字供应链-测试项目-花脸猫集测环境·测试账套-数字供应链-测试项目-春天里的小兔子(分开)'
    );
    assert.equal(seeded!.userName, '数字供应链-姜鑫-我是小花猫');
    assert.equal(seeded!.testUser, '15911200000');
    assert.equal(loadIntegrationTestAccounts(storePath).length, 1);

    // 再次 seed 不重复
    seedCurrentEnvAccountIntoStore('inte', { projectPath, storePath });
    assert.equal(loadIntegrationTestAccounts(storePath).length, 1);

    deleteIntegrationTestAccount(seeded!.id, storePath);
    assert.equal(loadIntegrationTestAccounts(storePath).length, 0);
    assert.equal(seedCurrentEnvAccountIntoStore('inte', { projectPath, storePath }), null);

    const listed = getIntegrationTestAccounts('inte', { projectPath, storePath });
    assert.equal(listed.accounts.length, 0);
    assert.equal(listed.current?.testUser, '15911200000');
  });
});
