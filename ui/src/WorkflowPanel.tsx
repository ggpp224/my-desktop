/* AI 生成 By Peng.Guo */
import { useEffect, useState } from 'react';
import { appendToolResultsToLogs } from './log-tools';
import type { WorkTerminal } from './MyWorkPanel';
import type { AppThemeTokens } from './domain/theme/appTheme';
import { Button } from './view/Button';

interface WorkflowPanelProps {
  apiBase: string;
  addLog: (line: string) => void;
  onStartWorkEmbedded: (payload: { sessionId: string; terminals: WorkTerminal[] }) => void;
  onOpenCommandCapability: () => void;
  themeTokens: AppThemeTokens;
}

type WorkflowItem = {
  name: string;
  label: string;
  desc: string;
  embedded?: boolean;
  stepCount?: number;
};

const FALLBACK_WORKFLOWS: WorkflowItem[] = [
  { name: 'start-work', label: '开始工作', desc: '一键启动常用研发环境（内嵌终端）', embedded: true },
  { name: 'start-work-external-terminal', label: '开始工作（外部终端）', desc: '一键启动常用研发环境（系统终端）' },
  { name: 'upgrade-react18-nova', label: '升级集测 react18 的 nova 版本', desc: '自动切 sprint、更新依赖并提交推送' },
  { name: 'upgrade-cc-web-nova', label: '升级集测 cc-web 的 nova 版本', desc: '自动切 sprint、更新依赖并提交推送' },
  { name: 'standalone', label: '启动 scm（standalone）', desc: '单独启动 scm 微应用（yarn dev）' },
];

export function WorkflowPanel({ apiBase, addLog, onStartWorkEmbedded, onOpenCommandCapability, themeTokens }: WorkflowPanelProps) {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>(FALLBACK_WORKFLOWS);
  const [totalSupported, setTotalSupported] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${apiBase}/workflows`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          panelWorkflows?: WorkflowItem[];
          commandCapabilityTotal?: number;
        };
        if (cancelled) return;
        const panel = data.panelWorkflows ?? [];
        if (panel.length > 0) setWorkflows(panel);
        if (typeof data.commandCapabilityTotal === 'number') {
          setTotalSupported(data.commandCapabilityTotal);
        }
      } catch {
        /* 使用 FALLBACK */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [apiBase]);

  const runWorkflow = async (name: string, label: string) => {
    setRunning(true);
    addLog(`执行工作流: ${label}（${name}）`);
    try {
      if (name === 'start-work') {
        const res = await fetch(`${apiBase}/workflow/${name}/embedded`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          addLog(`失败: ${data.error || '启动内嵌工作流失败'}`);
          return;
        }
        onStartWorkEmbedded({ sessionId: data.sessionId, terminals: data.terminals ?? [] });
        addLog(`工作流 ${label} 已在“我的工作”中启动`);
        return;
      }

      const chatRes = await fetch(`${apiBase}/agent/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: `/执行工作流 ${name}` }),
      });
      const chatData = await chatRes.json();
      appendToolResultsToLogs(chatData.toolResults, addLog);
      addLog(chatData.success ? `工作流 ${label} 完成` : `失败: ${chatData.error}`);
    } catch (e) {
      addLog(`请求失败: ${e}`);
    } finally {
      setRunning(false);
    }
  };

  return (
    <section style={{ padding: 16, borderBottom: `1px solid ${themeTokens.panelBorder}` }}>
      <h3 style={{ margin: '0 0 4px', fontSize: 14, color: themeTokens.textSecondary }}>
        Workflow（
        <button
          type="button"
          onClick={onOpenCommandCapability}
          disabled={totalSupported == null}
          title="查看支持指令明细"
          style={{
            margin: 0,
            padding: 0,
            border: 'none',
            background: 'none',
            font: 'inherit',
            color: themeTokens.tabActiveBorder,
            cursor: totalSupported == null ? 'default' : 'pointer',
            textDecoration: totalSupported == null ? 'none' : 'underline',
          }}
        >
          {totalSupported ?? '…'}
        </button>
        ）
      </h3>
      <p style={{ margin: '0 0 12px', fontSize: 11, color: themeTokens.textSecondary, lineHeight: 1.4 }}>
        独立指令总数（整段流程、工具、按项目部署/合并等）；流程内单步（如启动 react18）不计入
      </p>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {workflows.map(({ name, label, desc, stepCount }) => (
          <li key={name} style={{ marginBottom: 8 }}>
            <Button
              themeTokens={themeTokens}
              onClick={() => runWorkflow(name, label)}
              loading={running}
              disabled={running}
              variant="ghost"
              size="md"
              fullWidth
              style={{ justifyContent: 'flex-start' }}
            >
              {label}
            </Button>
            <div style={{ fontSize: 12, color: themeTokens.textSecondary, marginTop: 4, paddingLeft: 4 }}>
              {desc}
              {typeof stepCount === 'number' && stepCount > 0 ? ` · ${stepCount} 步` : ''}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
