/* AI 生成 By Peng.Guo */
import type {
  IntegrationTestAccountApplyResult,
  IntegrationTestAccountMutateResult,
  IntegrationTestAccountsResponse,
  IntegrationTestCatalog,
  IntegrationTestCommandPreview,
  IntegrationTestLastResults,
  IntegrationTestRunResponse,
  IntegrationTestSelection,
} from '../../domain/integrationTest/models';

export async function fetchIntegrationTestCatalog(apiBase: string): Promise<IntegrationTestCatalog> {
  const res = await fetch(`${apiBase}/integration-test/catalog`);
  if (!res.ok) throw new Error(`读取集成用例失败: ${res.status}`);
  return res.json() as Promise<IntegrationTestCatalog>;
}

export async function fetchIntegrationTestLastResults(apiBase: string): Promise<IntegrationTestLastResults> {
  const res = await fetch(`${apiBase}/integration-test/last-results`);
  if (!res.ok) throw new Error(`读取上次执行结果失败: ${res.status}`);
  return res.json() as Promise<IntegrationTestLastResults>;
}

export async function previewIntegrationTestCommand(
  apiBase: string,
  selection: IntegrationTestSelection
): Promise<IntegrationTestCommandPreview> {
  const res = await fetch(`${apiBase}/integration-test/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(selection),
  });
  if (!res.ok) throw new Error(`预览命令失败: ${res.status}`);
  return res.json() as Promise<IntegrationTestCommandPreview>;
}

export async function runIntegrationTests(
  apiBase: string,
  selection: IntegrationTestSelection
): Promise<IntegrationTestRunResponse> {
  const res = await fetch(`${apiBase}/integration-test/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(selection),
  });
  const data = (await res.json().catch(() => null)) as IntegrationTestRunResponse | null;
  if (data && typeof data.success === 'boolean') return data;
  return { success: false, error: `运行失败: ${res.status}` };
}

export async function fetchIntegrationTestAccounts(
  apiBase: string,
  env: string
): Promise<IntegrationTestAccountsResponse> {
  const q = new URLSearchParams();
  if (env) q.set('env', env);
  const res = await fetch(`${apiBase}/integration-test/accounts?${q.toString()}`);
  if (!res.ok) throw new Error(`读取账号列表失败: ${res.status}`);
  return res.json() as Promise<IntegrationTestAccountsResponse>;
}

export async function addIntegrationTestAccount(
  apiBase: string,
  text: string
): Promise<IntegrationTestAccountMutateResult> {
  const res = await fetch(`${apiBase}/integration-test/accounts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = (await res.json().catch(() => null)) as IntegrationTestAccountMutateResult | null;
  if (data && typeof data.ok === 'boolean') return data;
  return { ok: false, error: `添加账号失败: ${res.status}` };
}

export async function applyIntegrationTestAccount(
  apiBase: string,
  accountId: string,
  env: string
): Promise<IntegrationTestAccountApplyResult> {
  const res = await fetch(`${apiBase}/integration-test/accounts/apply`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId, env }),
  });
  const data = (await res.json().catch(() => null)) as IntegrationTestAccountApplyResult | null;
  if (data && typeof data.ok === 'boolean') return data;
  return { ok: false, error: `写回账号失败: ${res.status}` };
}

export async function deleteIntegrationTestAccount(
  apiBase: string,
  accountId: string
): Promise<IntegrationTestAccountMutateResult> {
  const res = await fetch(`${apiBase}/integration-test/accounts/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
  });
  const data = (await res.json().catch(() => null)) as IntegrationTestAccountMutateResult | null;
  if (data && typeof data.ok === 'boolean') return data;
  return { ok: false, error: `删除账号失败: ${res.status}` };
}
