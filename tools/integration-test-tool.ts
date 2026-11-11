/* AI 生成 By Peng.Guo */
/**
 * 「运行集成用例」应用服务：读取用例目录、预览命令、在系统终端运行 platform-front-integration-test。
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { config } from '../config/default.js';
import { runInTerminal } from './shell-tool.js';
import {
  buildIntegrationTestAccountLabel,
  parseEnvFileAccountMeta,
  parseIntegrationTestAccountDump,
} from './integration-test-account-parse.js';
import {
  deleteIntegrationTestAccount,
  findIntegrationTestAccount,
  isIntegrationTestAccountDismissed,
  loadIntegrationTestAccounts,
  upsertIntegrationTestAccount,
  type IStoredIntegrationTestAccount,
} from './integration-test-account-store.js';
import { scanIntegrationTestCases } from './integration-test-case-catalog.js';
import { buildIntegrationTestCommand } from './integration-test-command.js';
import { scanIntegrationTestEnvs } from './integration-test-env-catalog.js';
import {
  integrationTestEnvFileName,
  integrationTestEnvFilePath,
  readEnvFileVars,
  upsertEnvFileVars,
} from './integration-test-env-write.js';
import { readIntegrationTestLastResults } from './integration-test-last-results.js';
import { INTEGRATION_TEST_SUITES } from './integration-test-suites.js';
import type {
  IIntegrationTestAccountSummary,
  IIntegrationTestAccountsResponse,
  IIntegrationTestCatalog,
  IIntegrationTestCurrentIdentity,
  IIntegrationTestLastResults,
  IIntegrationTestSelection,
  IntegrationTestAccountApplyResult,
  IntegrationTestAccountMutateResult,
  IntegrationTestCommandResult,
} from './integration-test-types.js';

export interface IRunIntegrationTestsDeps {
  projectPath?: string;
  openTerminal?: (command: string) => Promise<void>;
}

export type RunIntegrationTestsResult =
  | { success: true; command: string; targets: string[] }
  | { success: false; error: string };

function defaultProjectPath(): string {
  return config.integrationTest.projectPath;
}

/** 只取请求体中的已知字段并收敛类型 */
export function parseIntegrationTestSelection(raw: unknown): IIntegrationTestSelection {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    env: typeof o.env === 'string' ? o.env : '',
    mode: o.mode === 'local' ? 'local' : 'remote',
    headless: o.headless === true,
    specs: Array.isArray(o.specs) ? o.specs.filter((s): s is string => typeof s === 'string') : [],
  };
}

export function getIntegrationTestCatalog(projectPath = defaultProjectPath()): IIntegrationTestCatalog {
  const catalog: IIntegrationTestCatalog = {
    projectPath,
    projectExists: Boolean(projectPath) && existsSync(projectPath) && statSync(projectPath).isDirectory(),
    envs: [],
    groups: [],
    error: '',
  };
  if (!catalog.projectExists) {
    catalog.error = projectPath
      ? `集成测试项目目录不存在：${projectPath}`
      : '未配置集成测试项目路径，请在 .env 设置 INTEGRATION_TEST_PROJECT_PATH';
    return catalog;
  }
  try {
    catalog.envs = scanIntegrationTestEnvs(projectPath);
    catalog.groups = scanIntegrationTestCases(projectPath);
    if (!catalog.groups.length) {
      const roots = INTEGRATION_TEST_SUITES.map((s) => s.testsRoot).join('、');
      catalog.error = `未在 ${roots} 下找到 *.spec.ts 用例`;
    }
  } catch (err) {
    catalog.error = `扫描集成测试项目失败：${err instanceof Error ? err.message : String(err)}`;
  }
  return catalog;
}

export function previewIntegrationTestCommand(
  selection: IIntegrationTestSelection,
  projectPath = defaultProjectPath()
): IntegrationTestCommandResult {
  const catalog = getIntegrationTestCatalog(projectPath);
  if (!catalog.projectExists) return { ok: false, error: catalog.error };
  return buildIntegrationTestCommand({ ...selection, projectPath, groups: catalog.groups });
}

/** 读取各套件最近一份 HTML 报告中的执行结果 */
export function getIntegrationTestLastResults(projectPath = defaultProjectPath()): IIntegrationTestLastResults {
  const catalog = getIntegrationTestCatalog(projectPath);
  if (!catalog.projectExists) return { cases: {}, reports: [], error: catalog.error };
  return readIntegrationTestLastResults(projectPath);
}

/** 在系统终端（Terminal.app 新窗口或新页签）中运行所选用例 */
export async function runIntegrationTests(
  selection: IIntegrationTestSelection,
  deps: IRunIntegrationTestsDeps = {}
): Promise<RunIntegrationTestsResult> {
  const result = previewIntegrationTestCommand(selection, deps.projectPath ?? defaultProjectPath());
  if (!result.ok) return { success: false, error: result.error };
  await (deps.openTerminal ?? runInTerminal)(result.command);
  return { success: true, command: result.command, targets: result.targets };
}

const ENV_ID_PATTERN = /^[A-Za-z0-9_-]*$/;

function toAccountSummary(a: IStoredIntegrationTestAccount): IIntegrationTestAccountSummary {
  return {
    id: a.id,
    label: a.label,
    testUser: a.testUser,
    hasPassword: Boolean(a.testPassword),
    portalBaseUrl: a.portalBaseUrl,
    appCode: a.appCode,
    domainName: a.domainName,
    bookCode: a.bookCode,
    envHint: a.envHint,
    orgName: a.orgName,
    bookName: a.bookName,
    userName: a.userName,
    updatedAt: a.updatedAt,
  };
}

export function readIntegrationTestCurrentIdentity(
  env: string,
  projectPath = defaultProjectPath()
): IIntegrationTestCurrentIdentity {
  const fileName = integrationTestEnvFileName(env);
  const filePath = integrationTestEnvFilePath(projectPath, env);
  const fileExists = Boolean(projectPath) && existsSync(filePath);
  const vars = fileExists
    ? readEnvFileVars(filePath, [
        'TEST_USER',
        'DOMAIN_NAME',
        'BOOK_CODE',
        'APP_CODE',
        'PORTAL_BASE_URL',
        'TEST_PASSWORD',
      ])
    : {};
  return {
    env,
    fileName,
    testUser: vars.TEST_USER || '',
    domainName: vars.DOMAIN_NAME || '',
    bookCode: vars.BOOK_CODE || '',
    appCode: vars.APP_CODE || '',
    portalBaseUrl: vars.PORTAL_BASE_URL || '',
    hasPassword: Boolean(vars.TEST_PASSWORD),
    fileExists,
  };
}

export interface IIntegrationTestAccountDeps {
  projectPath?: string;
  storePath?: string;
}

/**
 * 若当前 env 文件已有完整门户身份且不在本机列表中，则自动加入列表（保留原配置可选）。
 */
export function seedCurrentEnvAccountIntoStore(
  env: string,
  deps: IIntegrationTestAccountDeps = {}
): IStoredIntegrationTestAccount | null {
  const projectPath = deps.projectPath ?? defaultProjectPath();
  const filePath = integrationTestEnvFilePath(projectPath, env);
  if (!projectPath || !existsSync(filePath)) return null;
  const vars = readEnvFileVars(filePath, [
    'TEST_USER',
    'TEST_PASSWORD',
    'DOMAIN_NAME',
    'BOOK_CODE',
    'APP_CODE',
    'PORTAL_BASE_URL',
  ]);
  const testUser = vars.TEST_USER || '';
  const domainName = vars.DOMAIN_NAME || '';
  const bookCode = vars.BOOK_CODE || '';
  if (!testUser || !domainName || !bookCode) return null;

  const identity = { testUser, domainName, bookCode };
  if (isIntegrationTestAccountDismissed(identity, deps.storePath)) return null;

  let fileContent = '';
  try {
    fileContent = readFileSync(filePath, 'utf8');
  } catch {
    fileContent = '';
  }
  const meta = parseEnvFileAccountMeta(fileContent);
  const orgName = meta.orgName;
  const bookName = meta.bookName;
  const userName = meta.userName;
  const label = buildIntegrationTestAccountLabel({ orgName, bookName, userName, testUser });

  const existing = loadIntegrationTestAccounts(deps.storePath).find(
    (a) => a.testUser === testUser && a.domainName === domainName && a.bookCode === bookCode
  );
  if (existing) {
    const needsSecretFill =
      (!existing.testPassword && vars.TEST_PASSWORD) || (!existing.portalBaseUrl && vars.PORTAL_BASE_URL);
    const needsTitleUpgrade =
      (!existing.orgName && orgName) ||
      (!existing.bookName && bookName) ||
      (!existing.userName && userName) ||
      /^原配置\(/.test(existing.label);
    if (!needsSecretFill && !needsTitleUpgrade) return existing;
    return upsertIntegrationTestAccount(
      {
        testUser,
        testPassword: vars.TEST_PASSWORD || existing.testPassword,
        portalBaseUrl: vars.PORTAL_BASE_URL || existing.portalBaseUrl,
        appCode: vars.APP_CODE || existing.appCode || 'cc',
        domainName,
        bookCode,
        envHint: existing.envHint || env,
        orgName: existing.orgName || orgName,
        bookName: existing.bookName || bookName,
        userName: existing.userName || userName,
        label:
          existing.orgName || existing.bookName
            ? existing.label
            : orgName || bookName || userName
              ? label
              : existing.label,
      },
      deps.storePath
    );
  }

  return upsertIntegrationTestAccount(
    {
      testUser,
      testPassword: vars.TEST_PASSWORD || '',
      portalBaseUrl: vars.PORTAL_BASE_URL || '',
      appCode: vars.APP_CODE || 'cc',
      domainName,
      bookCode,
      envHint: env,
      orgName,
      bookName,
      userName,
      label,
    },
    deps.storePath
  );
}

/** 账号列表 + 指定 env 的当前身份（密码不回传）；自动把当前 env 原配置并入列表 */
export function getIntegrationTestAccounts(
  env = '',
  deps: IIntegrationTestAccountDeps = {}
): IIntegrationTestAccountsResponse {
  const projectPath = deps.projectPath ?? defaultProjectPath();
  const catalog = getIntegrationTestCatalog(projectPath);
  if (!catalog.projectExists) {
    return {
      accounts: loadIntegrationTestAccounts(deps.storePath).map(toAccountSummary),
      current: null,
    };
  }
  seedCurrentEnvAccountIntoStore(env, deps);
  const accounts = loadIntegrationTestAccounts(deps.storePath).map(toAccountSummary);
  return { accounts, current: readIntegrationTestCurrentIdentity(env, projectPath) };
}

/** 粘贴调试助手文本 → 解析并 upsert 到本机列表 */
export function addIntegrationTestAccountFromDump(
  text: string,
  deps: IIntegrationTestAccountDeps = {}
): IntegrationTestAccountMutateResult {
  const parsed = parseIntegrationTestAccountDump(text);
  if (!parsed.ok) return { ok: false, error: parsed.error, missing: parsed.missing };
  const stored = upsertIntegrationTestAccount(parsed.account, deps.storePath);
  return { ok: true, account: toAccountSummary(stored) };
}

/** 将已保存账号写回当前执行环境对应的 .env / .env.<env> */
export function applyIntegrationTestAccount(
  accountId: string,
  env: string,
  deps: IIntegrationTestAccountDeps = {}
): IntegrationTestAccountApplyResult {
  if (!ENV_ID_PATTERN.test(env)) return { ok: false, error: `非法的执行环境：${env}` };
  const projectPath = deps.projectPath ?? defaultProjectPath();
  const catalog = getIntegrationTestCatalog(projectPath);
  if (!catalog.projectExists) return { ok: false, error: catalog.error || '集成测试项目不可用' };

  const account = findIntegrationTestAccount(accountId, deps.storePath);
  if (!account) return { ok: false, error: `账号不存在：${accountId}` };

  const fileName = integrationTestEnvFileName(env);
  const filePath = integrationTestEnvFilePath(projectPath, env);
  // 只写门户身份；PORTAL_BASE_URL 归属执行环境文件，避免把 test 账号的云地址写进 .env.inte
  const vars: Record<string, string> = {
    APP_CODE: account.appCode || 'cc',
    DOMAIN_NAME: account.domainName,
    BOOK_CODE: account.bookCode,
    TENANT_ID: account.domainName,
    TEST_USER: account.testUser,
    // 无密码也必须显式写 TEST_PASSWORD=，否则会继承公共 .env 的占位密码
    TEST_PASSWORD: account.testPassword || '',
  };

  const written = upsertEnvFileVars(filePath, vars);
  if (!written.ok) return { ok: false, error: written.error };

  const current = readIntegrationTestCurrentIdentity(env, projectPath);
  const authHint = account.testPassword ? '有密码' : '无密免登';
  let message = `已写入 ${fileName}：${account.testUser} · ${account.domainName}/${account.bookCode}（${authHint}）`;
  if (account.envHint && account.envHint !== env) {
    message += `（文本环境=${account.envHint}，当前执行环境=${env || '默认'}）`;
  }
  return { ok: true, fileName, message, current };
}

export function removeIntegrationTestAccount(
  accountId: string,
  deps: IIntegrationTestAccountDeps = {}
): IntegrationTestAccountMutateResult {
  const existing = findIntegrationTestAccount(accountId, deps.storePath);
  if (!existing) return { ok: false, error: `账号不存在：${accountId}` };
  deleteIntegrationTestAccount(accountId, deps.storePath);
  return { ok: true, account: toAccountSummary(existing), message: '已从列表删除' };
}
