/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MF_DOMAIN_BINDINGS } from '../../config/mf-domain-bindings.js';
import type { IContextDomainEntryProfile } from '../domain-entry/declare.js';
import { inferCdnTemplate, mergeDomainCatalog } from '../domain-entry/domain-catalog.js';
import { contextProfileToPageConfig } from '../domain-entry/storage-contract.js';

const PLUS_URL =
  'https://cloud.static.chanjet.com/cc-front-biz-app-service-plus/test/remoteEntry.51011604b3.js';

describe('domain-entry catalog', () => {
  it('带 hash 的 appServicePlus URL 推断出 $env 模板', () => {
    assert.equal(inferCdnTemplate(PLUS_URL), 'cc-front-biz-app-service-plus/$env');
    assert.equal(
      inferCdnTemplate(
        'https://cloud.static.chanjet.com/saas-cc-web-homepage/f164/remoteEntry.js?ts=1'
      ),
      'saas-cc-web-homepage/$env'
    );
  });

  it('非默认 CDN 主机保留观测 URL，不臆造模板', () => {
    assert.equal(
      inferCdnTemplate('https://cdn.example.com/foo/inte/remoteEntry.abc.js'),
      null
    );
  });

  it('注册表多出的域排在静态表之后，且不覆盖已有 appService 端口', () => {
    const merged = mergeDomainCatalog(MF_DOMAIN_BINDINGS, {
      appService:
        'https://cloud.static.chanjet.com/cc-front-biz-app-service/test/remoteEntry.aaa.js',
      appServicePlus: PLUS_URL,
      homepage: 'https://cloud.static.chanjet.com/saas-cc-web-homepage/test/remoteEntry.js',
      custom: 'https://cdn.example.com/foo/inte/remoteEntry.abc.js',
    });
    const appService = merged.find((b) => b.mfDomain === 'appService');
    assert.equal(appService?.defaultPort, 8112);
    assert.equal(appService?.cdnTemplate, 'cc-front-biz-app-service/$env');

    const plus = merged.find((b) => b.mfDomain === 'appServicePlus');
    assert.equal(plus?.defaultPort, 8112);
    assert.equal(plus?.cdnTemplate, 'cc-front-biz-app-service-plus/$env');

    const staticLen = MF_DOMAIN_BINDINGS.length;
    assert.equal(merged[staticLen]?.mfDomain, 'homepage');
    assert.equal(merged[staticLen]?.defaultPort, 0);
    assert.equal(merged[staticLen]?.projectCode, '');
    assert.equal(merged[staticLen + 1]?.mfDomain, 'custom');
    assert.equal(merged[staticLen + 1]?.cdnTemplate, '');
    assert.equal(merged[staticLen + 1]?.observedUrl, 'https://cdn.example.com/foo/inte/remoteEntry.abc.js');
    assert.ok(
      merged.findIndex((b) => b.mfDomain === 'appService') <
        merged.findIndex((b) => b.mfDomain === 'appServicePlus')
    );
    assert.ok(
      merged.findIndex((b) => b.mfDomain === 'appServicePlus') <
        merged.findIndex((b) => b.mfDomain === 'homepage')
    );
  });

  it('有覆盖时写出的 domainEntry 含发现域的本境 CDN', () => {
    const bindings = mergeDomainCatalog(
      [
        {
          mfDomain: 'apphub',
          projectCode: 'cc-web2',
          defaultPort: 8079,
          kind: 'shell' as const,
          cdnTemplate: 'saas-cc-web/$env/apphub',
        },
      ],
      {
        appServicePlus: PLUS_URL,
        custom: 'https://cdn.example.com/foo/inte/remoteEntry.abc.js',
      }
    );
    const profile: IContextDomainEntryProfile = {
      contextEnv: 'test',
      enable: true,
      sources: { apphub: { kind: 'local', value: '8079' } },
      updatedAt: '',
    };
    const storage = contextProfileToPageConfig(profile, bindings);
    assert.equal(storage.domainEntry.apphub, 'http://localhost:8079/remoteEntry.js');
    assert.equal(
      storage.domainEntry.appServicePlus,
      'https://cloud.static.chanjet.com/cc-front-biz-app-service-plus/test/remoteEntry.js'
    );
    assert.equal(
      storage.domainEntry.custom,
      'https://cdn.example.com/foo/test/remoteEntry.abc.js'
    );
  });
});
