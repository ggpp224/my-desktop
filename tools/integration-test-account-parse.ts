/* AI 生成 By Peng.Guo */
/**
 * 从调试助手导出文本解析集成测试门户身份（账号 / 租户 / 账套 / 密码等）。
 */
export interface IParsedIntegrationTestAccount {
  testUser: string;
  testPassword: string;
  portalBaseUrl: string;
  appCode: string;
  domainName: string;
  bookCode: string;
  /** 文本中的「环境:」提示，如 test / inte；不驱动写回目标 */
  envHint: string;
  orgName: string;
  bookName: string;
  userName: string;
  /** 列表展示名 */
  label: string;
}

export type ParseIntegrationTestAccountResult =
  | { ok: true; account: IParsedIntegrationTestAccount }
  | { ok: false; error: string; missing: string[] };

function pickField(text: string, keys: string[]): string {
  for (const key of keys) {
    const re = new RegExp(`(?:^|\\n)\\s*${escapeRegExp(key)}\\s*[：:]\\s*(.*)\\s*$`, 'im');
    const m = text.match(re);
    if (m) {
      const v = m[1].trim();
      if (v && v !== '无') return v;
    }
  }
  return '';
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractAccountNumber(urlOrPath: string): string {
  const m = urlOrPath.match(/(?:^|[?&#])accountNumber=([^&#]*)/i);
  return m?.[1] ? decodeURIComponent(m[1]) : '';
}

function parsePortalShellFromUrl(url: string): { portalBaseUrl: string; appCode: string; domainName: string; bookCode: string } | null {
  try {
    const u = new URL(url.trim());
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length < 4) return null;
    const [appCode, domainName, bookCode] = parts;
    if (!appCode || !domainName || !bookCode) return null;
    if (!/^index\.html$/i.test(parts[3] ?? '') && parts.length >= 4) {
      // /cc/domain/book/index.html 或后续仍可取前三段
    }
    return {
      portalBaseUrl: u.origin,
      appCode,
      domainName,
      bookCode,
    };
  } catch {
    return null;
  }
}

function parseH5Query(url: string): { appCode: string; domainName: string; bookCode: string } | null {
  try {
    const u = new URL(url.trim());
    const domainName = u.searchParams.get('domainName')?.trim() || '';
    const bookCode = u.searchParams.get('bookCode')?.trim() || '';
    const appCode = u.searchParams.get('appName')?.trim() || u.searchParams.get('appCode')?.trim() || '';
    if (!domainName || !bookCode) return null;
    return { appCode: appCode || 'cc', domainName, bookCode };
  } catch {
    return null;
  }
}

/** 列表展示名：优先企业·账套，否则用户名/账号 */
export function buildIntegrationTestAccountLabel(parts: {
  orgName: string;
  bookName: string;
  userName: string;
  testUser: string;
}): string {
  if (parts.orgName && parts.bookName) return `${parts.orgName}·${parts.bookName}`;
  if (parts.orgName) return parts.orgName;
  if (parts.bookName) return parts.bookName;
  if (parts.userName && parts.testUser) return `${parts.userName}/${parts.testUser}`;
  if (parts.userName) return parts.userName;
  return parts.testUser || '未命名账号';
}

/** 从 .env 注释行提取「企业：」「账套：」「账号：…（用户名）」 */
export function parseEnvFileAccountMeta(content: string): {
  orgName: string;
  bookName: string;
  userName: string;
} {
  const pick = (key: string): string => {
    const m = content.match(new RegExp(`^#\\s*${escapeRegExp(key)}\\s*[：:]\\s*(.+)$`, 'm'));
    if (!m) return '';
    // 只剥 org-id / book-id 类尾注，保留账套名中的「(分开)」等业务括号
    return m[1]
      .replace(/（[^）]*(?:org-id|book-id|orgId|bookId)[^）]*）/gi, '')
      .replace(/\([^)]*(?:org-id|book-id|orgId|bookId)[^)]*\)/gi, '')
      .split(/[·|]/)[0]
      .trim();
  };
  const orgName = pick('企业');
  const bookName = pick('账套');
  let userName = '';
  const accountLine = content.match(/^#\s*账号\s*[：:]\s*(.+)$/m)?.[1] ?? '';
  const inParens = accountLine.match(/[（(]([^）)]+)[）)]/);
  if (inParens) userName = inParens[1].trim();
  return { orgName, bookName, userName };
}

/** 解析调试助手粘贴文本；至少需要 TEST_USER + DOMAIN_NAME + BOOK_CODE */
export function parseIntegrationTestAccountDump(text: string): ParseIntegrationTestAccountResult {
  const raw = (text ?? '').trim();
  if (!raw) return { ok: false, error: '粘贴内容为空', missing: ['TEST_USER', 'DOMAIN_NAME', 'BOOK_CODE'] };

  const orgName = pickField(raw, ['企业名称']);
  const bookName = pickField(raw, ['账套名称']);
  const userName = pickField(raw, ['用户名']);
  const envHint = pickField(raw, ['环境']).toLowerCase();
  let testUser = pickField(raw, ['账号']);
  let testPassword = pickField(raw, ['密码']);
  const pageUrl = pickField(raw, ['当前页面']);
  const h5Url = pickField(raw, ['H5调试助手URL', 'H5调试助手 Url', 'H5调试助手url']);

  let portalBaseUrl = '';
  let appCode = '';
  let domainName = '';
  let bookCode = '';

  const fromPage = pageUrl ? parsePortalShellFromUrl(pageUrl) : null;
  if (fromPage) {
    portalBaseUrl = fromPage.portalBaseUrl;
    appCode = fromPage.appCode;
    domainName = fromPage.domainName;
    bookCode = fromPage.bookCode;
  }
  if (!testUser && pageUrl) testUser = extractAccountNumber(pageUrl);

  const fromH5 = h5Url ? parseH5Query(h5Url) : null;
  if (fromH5) {
    if (!domainName) domainName = fromH5.domainName;
    if (!bookCode) bookCode = fromH5.bookCode;
    if (!appCode) appCode = fromH5.appCode;
  }

  // 全文扫门户 URL 兜底
  if (!domainName || !bookCode || !portalBaseUrl) {
    const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/g);
    for (const candidate of urlMatch ?? []) {
      const shell = parsePortalShellFromUrl(candidate);
      if (shell) {
        if (!portalBaseUrl) portalBaseUrl = shell.portalBaseUrl;
        if (!appCode) appCode = shell.appCode;
        if (!domainName) domainName = shell.domainName;
        if (!bookCode) bookCode = shell.bookCode;
        if (!testUser) testUser = extractAccountNumber(candidate);
        break;
      }
    }
  }

  if (!appCode) appCode = 'cc';

  const missing: string[] = [];
  if (!testUser) missing.push('TEST_USER');
  if (!domainName) missing.push('DOMAIN_NAME');
  if (!bookCode) missing.push('BOOK_CODE');
  if (missing.length) {
    return {
      ok: false,
      error: `无法解析账号身份，缺少：${missing.join('、')}`,
      missing,
    };
  }

  const account: IParsedIntegrationTestAccount = {
    testUser,
    testPassword,
    portalBaseUrl,
    appCode,
    domainName,
    bookCode,
    envHint,
    orgName,
    bookName,
    userName,
    label: buildIntegrationTestAccountLabel({ orgName, bookName, userName, testUser }),
  };
  return { ok: true, account };
}

/** 列表项稳定键：同 user+domain+book 视为同一账号 */
export function integrationTestAccountKey(account: Pick<IParsedIntegrationTestAccount, 'testUser' | 'domainName' | 'bookCode'>): string {
  return `${account.testUser}|${account.domainName}|${account.bookCode}`;
}
