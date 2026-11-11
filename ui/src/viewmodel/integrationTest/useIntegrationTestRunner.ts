/* AI 生成 By Peng.Guo */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pickUsableEnv, pruneSelection, setCasesSelected } from '../../domain/integrationTest/caseSelection';
import type {
  IntegrationTestAccountSummary,
  IntegrationTestCatalog,
  IntegrationTestCommandPreview,
  IntegrationTestCurrentIdentity,
  IntegrationTestLastResults,
  IntegrationTestRunMode,
  IntegrationTestSelection,
} from '../../domain/integrationTest/models';
import {
  addIntegrationTestAccount,
  applyIntegrationTestAccount,
  deleteIntegrationTestAccount,
  fetchIntegrationTestAccounts,
  fetchIntegrationTestCatalog,
  fetchIntegrationTestLastResults,
  previewIntegrationTestCommand,
  runIntegrationTests,
} from '../../infrastructure/integrationTest/integrationTestApi';
import {
  loadIntegrationTestSelection,
  saveIntegrationTestSelection,
} from '../../infrastructure/integrationTest/integrationTestSelectionRepository';

export type IntegrationTestRunFeedback = { ok: boolean; message: string };

function accountMatchesIdentity(
  account: IntegrationTestAccountSummary,
  current: IntegrationTestCurrentIdentity | null
): boolean {
  if (!current?.testUser || !current.domainName || !current.bookCode) return false;
  return (
    account.testUser === current.testUser &&
    account.domainName === current.domainName &&
    account.bookCode === current.bookCode
  );
}

export function useIntegrationTestRunner(apiBase: string, addLog: (line: string) => void) {
  const initial = useMemo(() => loadIntegrationTestSelection(), []);
  const [catalog, setCatalog] = useState<IntegrationTestCatalog | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [env, setEnv] = useState(initial?.env ?? '');
  const [mode, setMode] = useState<IntegrationTestRunMode>(initial?.mode ?? 'remote');
  const [headless, setHeadless] = useState(initial?.headless ?? false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial?.specs ?? []));
  const [keyword, setKeyword] = useState('');
  const [preview, setPreview] = useState<IntegrationTestCommandPreview | null>(null);
  const [running, setRunning] = useState(false);
  const [feedback, setFeedback] = useState<IntegrationTestRunFeedback | null>(null);
  const [lastResults, setLastResults] = useState<IntegrationTestLastResults | null>(null);
  const [loadingLastResults, setLoadingLastResults] = useState(false);
  const [accounts, setAccounts] = useState<IntegrationTestAccountSummary[]>([]);
  const [currentIdentity, setCurrentIdentity] = useState<IntegrationTestCurrentIdentity | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountFeedback, setAccountFeedback] = useState<IntegrationTestRunFeedback | null>(null);
  const previewSeq = useRef(0);

  const reloadAccounts = useCallback(
    async (envId: string) => {
      if (!apiBase) return;
      try {
        const data = await fetchIntegrationTestAccounts(apiBase, envId);
        setAccounts(data.accounts);
        setCurrentIdentity(data.current);
      } catch (e) {
        setAccountFeedback({ ok: false, message: e instanceof Error ? e.message : String(e) });
      }
    },
    [apiBase]
  );

  const reload = useCallback(async () => {
    if (!apiBase) return;
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchIntegrationTestCatalog(apiBase);
      setCatalog(data);
      setEnv((prev) => pickUsableEnv(data.envs, prev));
      setSelected((prev) => pruneSelection(prev, data.groups));
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!apiBase || !catalog?.projectExists) return;
    void reloadAccounts(env);
  }, [apiBase, catalog?.projectExists, env, reloadAccounts]);

  const selection = useMemo<IntegrationTestSelection>(
    () => ({ env, mode, headless, specs: [...selected] }),
    [env, mode, headless, selected]
  );

  useEffect(() => {
    if (!apiBase || !catalog?.projectExists) {
      setPreview(null);
      return;
    }
    const seq = ++previewSeq.current;
    previewIntegrationTestCommand(apiBase, selection)
      .then((result) => {
        if (seq === previewSeq.current) setPreview(result);
      })
      .catch((e) => {
        if (seq === previewSeq.current) setPreview({ ok: false, error: e instanceof Error ? e.message : String(e) });
      });
  }, [apiBase, catalog, selection]);

  const toggleCases = useCallback((specPaths: string[], checked: boolean) => {
    setSelected((prev) => setCasesSelected(prev, specPaths, checked));
  }, []);

  const clearSelection = useCallback(() => setSelected(new Set()), []);

  const loadLastResults = useCallback(async () => {
    if (!apiBase) return;
    setLoadingLastResults(true);
    try {
      setLastResults(await fetchIntegrationTestLastResults(apiBase));
    } catch (e) {
      setLastResults({ cases: {}, reports: [], error: e instanceof Error ? e.message : String(e) });
    } finally {
      setLoadingLastResults(false);
    }
  }, [apiBase]);

  const run = useCallback(async () => {
    setRunning(true);
    setFeedback(null);
    try {
      const result = await runIntegrationTests(apiBase, selection);
      if (result.success) {
        saveIntegrationTestSelection(selection);
        setFeedback({ ok: true, message: `已在系统终端启动：${result.command}` });
        addLog(`运行集成用例：${result.command}`);
      } else {
        setFeedback({ ok: false, message: result.error });
        addLog(`运行集成用例失败：${result.error}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setFeedback({ ok: false, message: msg });
      addLog(`运行集成用例失败：${msg}`);
    } finally {
      setRunning(false);
    }
  }, [apiBase, selection, addLog]);

  const submitPasteAccount = useCallback(async () => {
    setAccountBusy(true);
    setAccountFeedback(null);
    try {
      const result = await addIntegrationTestAccount(apiBase, pasteText);
      if (!result.ok) {
        setAccountFeedback({ ok: false, message: result.error });
        return;
      }
      setPasteText('');
      setPasteOpen(false);
      await reloadAccounts(env);
      let msg = `已加入账号：${result.account.label}`;
      if (result.account.envHint && result.account.envHint !== env) {
        msg += `（文本环境=${result.account.envHint}，当前执行环境=${env || '默认'}，点选后写入当前环境）`;
      }
      setAccountFeedback({ ok: true, message: msg });
      addLog(msg);
    } catch (e) {
      setAccountFeedback({ ok: false, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setAccountBusy(false);
    }
  }, [apiBase, pasteText, env, reloadAccounts, addLog]);

  const applyAccount = useCallback(
    async (accountId: string) => {
      if (!accountId) return;
      const alreadyActive = accounts.some(
        (a) => a.id === accountId && accountMatchesIdentity(a, currentIdentity)
      );
      if (alreadyActive) return;

      setAccountBusy(true);
      setAccountFeedback(null);
      try {
        const result = await applyIntegrationTestAccount(apiBase, accountId, env);
        if (!result.ok) {
          setAccountFeedback({ ok: false, message: result.error });
          addLog(`写回账号失败：${result.error}`);
          return;
        }
        setCurrentIdentity(result.current);
        setAccountFeedback({ ok: true, message: result.message });
        addLog(result.message);
        await reloadAccounts(env);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setAccountFeedback({ ok: false, message: msg });
        addLog(`写回账号失败：${msg}`);
      } finally {
        setAccountBusy(false);
      }
    },
    [apiBase, env, reloadAccounts, addLog, accounts, currentIdentity]
  );

  const removeAccount = useCallback(
    async (accountId: string) => {
      setAccountBusy(true);
      setAccountFeedback(null);
      try {
        const result = await deleteIntegrationTestAccount(apiBase, accountId);
        if (!result.ok) {
          setAccountFeedback({ ok: false, message: result.error });
          return;
        }
        await reloadAccounts(env);
        setAccountFeedback({ ok: true, message: `已删除：${result.account.label}` });
      } catch (e) {
        setAccountFeedback({ ok: false, message: e instanceof Error ? e.message : String(e) });
      } finally {
        setAccountBusy(false);
      }
    },
    [apiBase, env, reloadAccounts]
  );

  const activeAccountId = useMemo(
    () => accounts.find((a) => accountMatchesIdentity(a, currentIdentity))?.id ?? '',
    [accounts, currentIdentity]
  );

  return {
    catalog,
    loading,
    loadError,
    env,
    setEnv,
    mode,
    setMode,
    headless,
    setHeadless,
    selected,
    toggleCases,
    clearSelection,
    keyword,
    setKeyword,
    preview,
    running,
    feedback,
    run,
    reload,
    lastResults,
    loadingLastResults,
    loadLastResults,
    accounts,
    currentIdentity,
    activeAccountId,
    pasteOpen,
    setPasteOpen,
    pasteText,
    setPasteText,
    accountBusy,
    accountFeedback,
    submitPasteAccount,
    applyAccount,
    removeAccount,
  };
}
