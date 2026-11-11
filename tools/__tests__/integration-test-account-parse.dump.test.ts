/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  integrationTestAccountKey,
  parseIntegrationTestAccountDump,
} from '../integration-test-account-parse.js';

const SAMPLE = `账号:15210000590
用户名:用户0590
产品ID:3414
产品名称:好业财
产品版本名称:专业版
云部署:81
角色:库管,老板
环境:test
企业ID:1237640674001485
企业名称:测试租户-数字营销-日常测试
用户ID:393215737557550
账套名称:测试帐套_数字制造_日常测试
账套ID:2567060911581060
当前页面:https://test-cloud.chanjet.com/cc/uhqk5xrmfvcn/4unrinj4z8/index.html?autoLogin=true&accountNumber=15210000590#/voucher-bom-new/ts?pageId=voucher-bom-new%2Fts
异常信息URL:无
H5调试助手URL:https://test-chanjet-h5-hub.chanjet.com/mainapp/#/?orgId=1237640674001485&userId=393215737557550&appName=cc&domainName=uhqk5xrmfvcn&bookCode=4unrinj4z8&passport=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.xxx
异常返回值:无

token:bc-b3325a29-61dd-44e9-83d1-00afbcd837b7
book-id:2567060911581060
org-id:1237640674001485
Content-Type:application/json
app-id:30966

密码：800910hF`;

describe('integration-test-account-parse dump', () => {
  it('从调试助手样例提取门户身份与展示名', () => {
    const r = parseIntegrationTestAccountDump(SAMPLE);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.account.testUser, '15210000590');
    assert.equal(r.account.testPassword, '800910hF');
    assert.equal(r.account.portalBaseUrl, 'https://test-cloud.chanjet.com');
    assert.equal(r.account.appCode, 'cc');
    assert.equal(r.account.domainName, 'uhqk5xrmfvcn');
    assert.equal(r.account.bookCode, '4unrinj4z8');
    assert.equal(r.account.envHint, 'test');
    assert.match(r.account.label, /测试租户-数字营销-日常测试/);
    assert.match(r.account.label, /测试帐套_数字制造_日常测试/);
    assert.equal(r.account.userName, '用户0590');
    assert.equal(integrationTestAccountKey(r.account), '15210000590|uhqk5xrmfvcn|4unrinj4z8');
  });

  it('空文本或缺少关键字段时返回 missing', () => {
    assert.equal(parseIntegrationTestAccountDump('').ok, false);
    const r = parseIntegrationTestAccountDump('账号:1\n密码:x');
    assert.equal(r.ok, false);
    if (r.ok) return;
    assert.ok(r.missing.includes('DOMAIN_NAME'));
    assert.ok(r.missing.includes('BOOK_CODE'));
  });

  it('仅有门户 URL 时可推导 accountNumber 与壳路径', () => {
    const r = parseIntegrationTestAccountDump(
      '当前页面:https://inte-cloud.chanjet.com/cc/uhwr78vnst8x/3axr8fvxct/index.html?autoLogin=true&accountNumber=15911200000\n密码:123'
    );
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.account.testUser, '15911200000');
    assert.equal(r.account.domainName, 'uhwr78vnst8x');
    assert.equal(r.account.bookCode, '3axr8fvxct');
    assert.equal(r.account.testPassword, '123');
  });

  it('从 env 注释解析企业/账套/用户名', async () => {
    const { parseEnvFileAccountMeta, buildIntegrationTestAccountLabel } = await import('../integration-test-account-parse.js');
    const meta = parseEnvFileAccountMeta(
      [
        '# 企业：测试租户-数字供应链-测试项目-蹲蹲旺铺订单（org-id 123）',
        '# 账套：测试账套-数字供应链-测试项目-春天里的小兔子(分开)（book-id 456）',
        '# 账号：15911200000（数字供应链-姜鑫-我是小花猫）· 好业财专业版',
      ].join('\n')
    );
    assert.equal(meta.orgName, '测试租户-数字供应链-测试项目-蹲蹲旺铺订单');
    assert.equal(meta.bookName, '测试账套-数字供应链-测试项目-春天里的小兔子(分开)');
    assert.equal(meta.userName, '数字供应链-姜鑫-我是小花猫');
    assert.equal(
      buildIntegrationTestAccountLabel({ ...meta, testUser: '15911200000' }),
      '测试租户-数字供应链-测试项目-蹲蹲旺铺订单·测试账套-数字供应链-测试项目-春天里的小兔子(分开)'
    );
  });
});
