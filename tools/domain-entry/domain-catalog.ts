/* AI 生成 By Peng.Guo */
import { MF_CDN_HOST, type IMfLocalBinding } from '../../config/mf-domain-bindings.js';

const ENV_SEGMENT_RE =
  /^(test|pre-test|inte|inte2|prod|prod2|moni|moni2|hotfix|dev|test2|f\d+)$/i;
const REMOTE_ENTRY_FILE_RE = /^remoteEntry(?:\.[^/]+)?\.js$/i;

/**
 * 从页面 remoteEntry URL 推断 CDN 模板。
 * 仅接受默认静态资源主机上的 `.../{env}/remoteEntry[.hash].js`。
 * 例：`.../cc-front-biz-app-service-plus/test/remoteEntry.51011604b3.js`
 * → `cc-front-biz-app-service-plus/$env`
 */
export function inferCdnTemplate(
  remoteEntryUrl: string,
  cdnHost: string = MF_CDN_HOST
): string | null {
  const raw = String(remoteEntryUrl || '').split('?')[0]?.trim() ?? '';
  if (!raw) return null;
  let parsed: URL;
  let hostUrl: URL;
  try {
    parsed = new URL(raw);
    hostUrl = new URL(cdnHost.replace(/\/$/, ''));
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.host !== hostUrl.host) return null;
  const parts = parsed.pathname.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const file = parts[parts.length - 1] ?? '';
  if (!REMOTE_ENTRY_FILE_RE.test(file)) return null;
  const envIndex = parts.findIndex((seg, i) => i < parts.length - 1 && ENV_SEGMENT_RE.test(seg));
  if (envIndex < 0) return null;
  const templateParts = parts.slice(0, -1);
  templateParts[envIndex] = '$env';
  return templateParts.join('/');
}

export function normalizeDomainRegistry(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const domain = String(key || '').trim();
    if (!domain || typeof value !== 'string') continue;
    const url = value.split('?')[0]?.trim() ?? '';
    if (!url) continue;
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      continue;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
    out[domain] = url;
  }
  return out;
}

/**
 * 静态绑定在前（端口 / 项目 / 模板以静态表为准）。
 * 注册表中多出的域追加在后：能推断模板则写入 cdnTemplate，否则保留 observedUrl。
 */
export function mergeDomainCatalog(
  staticBindings: readonly IMfLocalBinding[],
  registry: Record<string, string> | undefined | null
): IMfLocalBinding[] {
  const merged = staticBindings.map((b) => ({ ...b }));
  const known = new Set(merged.map((b) => b.mfDomain));
  const entries = registry && typeof registry === 'object' ? registry : {};
  for (const [domain, url] of Object.entries(entries)) {
    const name = String(domain || '').trim();
    const raw = typeof url === 'string' ? url.split('?')[0]?.trim() ?? '' : '';
    if (!name || !raw || known.has(name)) continue;
    const cdnTemplate = inferCdnTemplate(raw) || '';
    const row: IMfLocalBinding = {
      mfDomain: name,
      projectCode: '',
      defaultPort: 0,
      kind: 'remote',
      cdnTemplate,
    };
    if (!cdnTemplate) row.observedUrl = raw;
    merged.push(row);
    known.add(name);
  }
  return merged;
}
