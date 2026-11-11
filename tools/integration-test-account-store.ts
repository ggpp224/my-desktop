/* AI 生成 By Peng.Guo */
/**
 * 本机持久化集成测试账号列表（含密码，不进 git）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import {
  integrationTestAccountKey,
  type IParsedIntegrationTestAccount,
} from './integration-test-account-parse.js';

export interface IStoredIntegrationTestAccount {
  id: string;
  label: string;
  testUser: string;
  testPassword: string;
  portalBaseUrl: string;
  appCode: string;
  domainName: string;
  bookCode: string;
  envHint: string;
  orgName: string;
  bookName: string;
  userName: string;
  updatedAt: number;
}

export type IntegrationTestAccountStorePath = string;

type AccountStoreFile = {
  accounts: IStoredIntegrationTestAccount[];
  /** 用户主动删除后，不再从 env 自动 seed 的身份键 */
  dismissedKeys: string[];
};

function defaultStorePath(): string {
  return path.join(process.cwd(), 'runtime', 'integration-test-accounts.json');
}

function accountIdentityId(account: Pick<IParsedIntegrationTestAccount, 'testUser' | 'domainName' | 'bookCode'>): string {
  const key = integrationTestAccountKey(account);
  return createHash('sha1').update(key).digest('hex').slice(0, 12);
}

function readStoreFile(storePath: string): AccountStoreFile {
  if (!existsSync(storePath)) return { accounts: [], dismissedKeys: [] };
  try {
    const raw = JSON.parse(readFileSync(storePath, 'utf8')) as {
      accounts?: unknown;
      dismissedKeys?: unknown;
    };
    const accounts = Array.isArray(raw.accounts)
      ? raw.accounts
          .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object')
          .map((a) => ({
            id: typeof a.id === 'string' ? a.id : randomUUID(),
            label: typeof a.label === 'string' ? a.label : '',
            testUser: typeof a.testUser === 'string' ? a.testUser : '',
            testPassword: typeof a.testPassword === 'string' ? a.testPassword : '',
            portalBaseUrl: typeof a.portalBaseUrl === 'string' ? a.portalBaseUrl : '',
            appCode: typeof a.appCode === 'string' ? a.appCode : 'cc',
            domainName: typeof a.domainName === 'string' ? a.domainName : '',
            bookCode: typeof a.bookCode === 'string' ? a.bookCode : '',
            envHint: typeof a.envHint === 'string' ? a.envHint : '',
            orgName: typeof a.orgName === 'string' ? a.orgName : '',
            bookName: typeof a.bookName === 'string' ? a.bookName : '',
            userName: typeof a.userName === 'string' ? a.userName : '',
            updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : 0,
          }))
          .filter((a) => a.testUser && a.domainName && a.bookCode)
          .sort((a, b) => b.updatedAt - a.updatedAt)
      : [];
    const dismissedKeys = Array.isArray(raw.dismissedKeys)
      ? raw.dismissedKeys.filter((k): k is string => typeof k === 'string')
      : [];
    return { accounts, dismissedKeys };
  } catch {
    return { accounts: [], dismissedKeys: [] };
  }
}

export function loadIntegrationTestAccounts(storePath?: string): IStoredIntegrationTestAccount[] {
  return readStoreFile(storePath || defaultStorePath()).accounts;
}

export function isIntegrationTestAccountDismissed(
  account: Pick<IParsedIntegrationTestAccount, 'testUser' | 'domainName' | 'bookCode'>,
  storePath?: string
): boolean {
  const key = integrationTestAccountKey(account);
  return readStoreFile(storePath || defaultStorePath()).dismissedKeys.includes(key);
}

function saveStoreFile(data: AccountStoreFile, storePath: string): void {
  const dir = path.dirname(storePath);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  writeFileSync(storePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

/** 按 user+domain+book upsert；返回存储后的账号（会从 dismissed 中移除该身份） */
export function upsertIntegrationTestAccount(
  parsed: IParsedIntegrationTestAccount,
  storePath?: string
): IStoredIntegrationTestAccount {
  const file = storePath || defaultStorePath();
  const store = readStoreFile(file);
  const accounts = store.accounts;
  const id = accountIdentityId(parsed);
  const identityKey = integrationTestAccountKey(parsed);
  const next: IStoredIntegrationTestAccount = {
    id,
    label: parsed.label,
    testUser: parsed.testUser,
    testPassword: parsed.testPassword,
    portalBaseUrl: parsed.portalBaseUrl,
    appCode: parsed.appCode || 'cc',
    domainName: parsed.domainName,
    bookCode: parsed.bookCode,
    envHint: parsed.envHint,
    orgName: parsed.orgName,
    bookName: parsed.bookName,
    userName: parsed.userName,
    updatedAt: Date.now(),
  };
  const idx = accounts.findIndex((a) => a.id === id || integrationTestAccountKey(a) === identityKey);
  // 空密码视为免登意图：清空原密码，不保留旧值（避免占位密码残留导致错误 encrypTkey）
  if (idx >= 0) accounts[idx] = { ...accounts[idx], ...next, id: accounts[idx].id || id };
  else accounts.unshift(next);
  saveStoreFile(
    {
      accounts,
      dismissedKeys: store.dismissedKeys.filter((k) => k !== identityKey),
    },
    file
  );
  return idx >= 0 ? accounts[idx] : next;
}

export function deleteIntegrationTestAccount(accountId: string, storePath?: string): boolean {
  const file = storePath || defaultStorePath();
  const store = readStoreFile(file);
  const removed = store.accounts.find((a) => a.id === accountId);
  const accounts = store.accounts.filter((a) => a.id !== accountId);
  if (!removed) return false;
  const key = integrationTestAccountKey(removed);
  const dismissedKeys = store.dismissedKeys.includes(key) ? store.dismissedKeys : [...store.dismissedKeys, key];
  saveStoreFile({ accounts, dismissedKeys }, file);
  return true;
}

export function findIntegrationTestAccount(
  accountId: string,
  storePath?: string
): IStoredIntegrationTestAccount | null {
  return loadIntegrationTestAccounts(storePath).find((a) => a.id === accountId) ?? null;
}
