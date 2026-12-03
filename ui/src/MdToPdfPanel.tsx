/* AI 生成 By Peng.Guo */
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import type { AppThemeTokens } from './domain/theme/appTheme';
import { Button } from './view/Button';

type MdToPdfResult = {
  success: boolean;
  mdPath?: string;
  pdfPath?: string;
  pageSizeMm?: { widthMm: number; heightMm: number };
  error?: string;
};

type MdPdfGenerateOptions = {
  contentWidthMm?: number;
  contentHeightMm?: number;
};

type WidthPresetId = 'a4' | 'wide' | 'ultra' | 'custom';

type MdPathRow = {
  id: string;
  path: string;
  checked: boolean;
};

type BatchGenerateResult = {
  success: boolean;
  items: MdToPdfResult[];
  error?: string;
};

const WIDTH_PRESETS: Array<{
  id: Exclude<WidthPresetId, 'custom'>;
  label: string;
  widthMm: number;
  heightMm: number;
}> = [
  { id: 'a4', label: 'A4（210mm）', widthMm: 210, heightMm: 297 },
  { id: 'wide', label: '宽（297mm）', widthMm: 297, heightMm: 420 },
  { id: 'ultra', label: '超宽（420mm）', widthMm: 420, heightMm: 594 },
];

const CUSTOM_WIDTH_MIN = 120;
const CUSTOM_WIDTH_MAX = 800;
const DEFAULT_ROW_COUNT = 3;

type ElectronMdPdfApi = {
  pickMdFile?: () => Promise<{ canceled: boolean; filePath?: string }>;
  generateMdPdf?: (mdFilePath: string, options?: MdPdfGenerateOptions) => Promise<MdToPdfResult>;
};

interface MdToPdfPanelProps {
  addLog: (line: string) => void;
  themeTokens: AppThemeTokens;
}

function getElectronMdPdfApi(): ElectronMdPdfApi | undefined {
  return (window as Window & { electronAPI?: ElectronMdPdfApi }).electronAPI;
}

function clampCustomWidth(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return Math.min(CUSTOM_WIDTH_MAX, Math.max(CUSTOM_WIDTH_MIN, Math.round(n)));
}

function createPathRow(path = '', checked = true): MdPathRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    path,
    checked,
  };
}

function createDefaultRows(): MdPathRow[] {
  return Array.from({ length: DEFAULT_ROW_COUNT }, () => createPathRow());
}

export function MdToPdfPanel({ addLog, themeTokens }: MdToPdfPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<MdPathRow[]>(createDefaultRows);
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<BatchGenerateResult | null>(null);
  const [widthPreset, setWidthPreset] = useState<WidthPresetId>('wide');
  const [customWidthMm, setCustomWidthMm] = useState('360');

  const electronApi = getElectronMdPdfApi();
  const selectedPaths = useMemo(
    () =>
      rows
        .filter((row) => row.checked && row.path.trim())
        .map((row) => row.path.trim()),
    [rows]
  );
  const canGenerate = selectedPaths.length > 0 && Boolean(electronApi?.generateMdPdf);

  const resolvedLayout = useMemo((): MdPdfGenerateOptions | null => {
    if (widthPreset === 'custom') {
      const widthMm = clampCustomWidth(customWidthMm);
      if (widthMm == null) return null;
      return {
        contentWidthMm: widthMm,
        contentHeightMm: Math.round(widthMm * Math.SQRT2),
      };
    }
    const preset = WIDTH_PRESETS.find((item) => item.id === widthPreset) ?? WIDTH_PRESETS[0];
    return { contentWidthMm: preset.widthMm, contentHeightMm: preset.heightMm };
  }, [widthPreset, customWidthMm]);

  const assignPathToRows = (filePath: string) => {
    setRows((prev) => {
      const next = [...prev];
      const emptyIndex = next.findIndex((row) => !row.path.trim());
      if (emptyIndex >= 0) {
        next[emptyIndex] = { ...next[emptyIndex], path: filePath, checked: true };
        return next;
      }
      return [...next, createPathRow(filePath, true)];
    });
    setResult(null);
  };

  const pickViaDialog = async () => {
    if (!electronApi?.pickMdFile) {
      fileInputRef.current?.click();
      return;
    }
    const picked = await electronApi.pickMdFile();
    if (picked.canceled || !picked.filePath) return;
    assignPathToRows(picked.filePath);
  };

  const onFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const pathFromElectron = (file as File & { path?: string }).path;
    if (pathFromElectron) {
      assignPathToRows(pathFromElectron);
      event.target.value = '';
      return;
    }
    setResult({
      success: false,
      items: [],
      error: '无法获取本地文件路径，请使用「选择 MD 文件」或粘贴绝对路径（需 Electron 桌面端）',
    });
    event.target.value = '';
  };

  const onPathInputChange = (id: string, value: string) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, path: value } : row)));
    setResult(null);
  };

  const onCheckedChange = (id: string, checked: boolean) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, checked } : row)));
    setResult(null);
  };

  const addRow = () => {
    setRows((prev) => [...prev, createPathRow()]);
  };

  const generate = async () => {
    if (selectedPaths.length === 0) return;
    if (!electronApi?.generateMdPdf) {
      setResult({ success: false, items: [], error: 'PDF 生成仅支持 Electron 桌面端' });
      return;
    }
    if (!resolvedLayout) {
      setResult({
        success: false,
        items: [],
        error: `自定义宽度请输入 ${CUSTOM_WIDTH_MIN}–${CUSTOM_WIDTH_MAX} 之间的数字（mm）`,
      });
      return;
    }
    setGenerating(true);
    setResult(null);
    addLog(
      `开始批量生成 PDF（${selectedPaths.length} 个）：内容宽 ${resolvedLayout.contentWidthMm}mm`
    );
    const items: MdToPdfResult[] = [];
    try {
      for (const path of selectedPaths) {
        addLog(`开始生成 PDF：${path}`);
        try {
          const data = await electronApi.generateMdPdf(path, resolvedLayout);
          items.push({ ...data, mdPath: data.mdPath ?? path });
          if (data.success && data.pdfPath) {
            const sizeText = data.pageSizeMm
              ? `（${data.pageSizeMm.widthMm}×${data.pageSizeMm.heightMm}mm）`
              : '';
            addLog(`PDF 已生成：${data.pdfPath}${sizeText}`);
          } else {
            addLog(`PDF 生成失败：${data.error ?? '未知错误'}（${path}）`);
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          items.push({ success: false, mdPath: path, error: msg });
          addLog(`PDF 生成失败：${msg}（${path}）`);
        }
      }
      const allOk = items.every((item) => item.success);
      setResult({ success: allOk, items });
      addLog(
        allOk
          ? `批量生成完成：全部成功（${items.length}）`
          : `批量生成完成：成功 ${items.filter((i) => i.success).length}/${items.length}`
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: 16 }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: themeTokens.textPrimary }}>MD 生成 PDF</h2>
      <p style={{ margin: '0 0 16px', fontSize: 13, color: themeTokens.textSecondary, lineHeight: 1.6 }}>
        选择本地 <code>.md</code> 文件，或直接粘贴/输入绝对路径；勾选多个后点「生成」，会在<strong>本机下载目录</strong>依次输出同名
        <code>.pdf</code>，排版为 GitLab 风格（含表格、代码高亮、<code>```mermaid</code> 流程图 / subgraph）。
        不打印时可把<strong>内容宽度</strong>调宽，宽表更易读。
      </p>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 6,
        }}
      >
        <label style={{ fontSize: 12, color: themeTokens.textSecondary }}>
          MD 文件绝对路径（默认 3 行，勾选后可一次生成多个）
        </label>
        <Button themeTokens={themeTokens} onClick={addRow} variant="soft" size="sm">
          添加一行
        </Button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
        {rows.map((row, index) => (
          <div
            key={row.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                flexShrink: 0,
                fontSize: 12,
                color: themeTokens.textSecondary,
                cursor: 'pointer',
                userSelect: 'none',
              }}
              title="勾选后参与生成"
            >
              <input
                type="checkbox"
                checked={row.checked}
                onChange={(event) => onCheckedChange(row.id, event.target.checked)}
              />
              {index + 1}
            </label>
            <input
              type="text"
              value={row.path}
              onChange={(event) => onPathInputChange(row.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canGenerate && !generating) {
                  event.preventDefault();
                  void generate();
                }
              }}
              placeholder="粘贴或输入绝对路径，例如 /Users/me/docs/readme.md"
              spellCheck={false}
              style={{
                flex: 1,
                minWidth: 0,
                boxSizing: 'border-box',
                padding: '10px 12px',
                borderRadius: 6,
                border: `1px solid ${themeTokens.inputBorder}`,
                background: themeTokens.inputBackground,
                color: themeTokens.textPrimary,
                fontSize: 13,
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                opacity: row.checked ? 1 : 0.65,
              }}
            />
          </div>
        ))}
      </div>
      <label
        style={{
          display: 'block',
          marginBottom: 6,
          fontSize: 12,
          color: themeTokens.textSecondary,
        }}
      >
        内容宽度（屏读宽表可调宽；默认「宽」）
      </label>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        {WIDTH_PRESETS.map((preset) => {
          const active = widthPreset === preset.id;
          return (
            <Button
              key={preset.id}
              themeTokens={themeTokens}
              onClick={() => setWidthPreset(preset.id)}
              variant={active ? 'solid' : 'soft'}
              size="sm"
            >
              {preset.label}
            </Button>
          );
        })}
        <Button
          themeTokens={themeTokens}
          onClick={() => setWidthPreset('custom')}
          variant={widthPreset === 'custom' ? 'solid' : 'soft'}
          size="sm"
        >
          自定义
        </Button>
        {widthPreset === 'custom' && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: themeTokens.textSecondary }}>
            <input
              type="number"
              min={CUSTOM_WIDTH_MIN}
              max={CUSTOM_WIDTH_MAX}
              step={10}
              value={customWidthMm}
              onChange={(event) => setCustomWidthMm(event.target.value)}
              style={{
                width: 88,
                padding: '6px 8px',
                borderRadius: 6,
                border: `1px solid ${themeTokens.inputBorder}`,
                background: themeTokens.inputBackground,
                color: themeTokens.textPrimary,
                fontSize: 13,
              }}
            />
            mm（{CUSTOM_WIDTH_MIN}–{CUSTOM_WIDTH_MAX}）
          </label>
        )}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <Button themeTokens={themeTokens} onClick={() => void pickViaDialog()} variant="solid" size="md">
          选择 MD 文件
        </Button>
        <Button
          themeTokens={themeTokens}
          onClick={() => fileInputRef.current?.click()}
          variant="soft"
          size="md"
        >
          上传 MD
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".md,.markdown,text/markdown"
          style={{ display: 'none' }}
          onChange={onFileInputChange}
        />
        <Button
          themeTokens={themeTokens}
          onClick={() => void generate()}
          variant="solid"
          size="md"
          loading={generating}
          disabled={!canGenerate}
        >
          {selectedPaths.length > 1 ? `生成（${selectedPaths.length}）` : '生成'}
        </Button>
      </div>
      {selectedPaths.length === 0 && (
        <div style={{ marginBottom: 12, fontSize: 12, color: themeTokens.textSecondary }}>
          尚未勾选有效路径：在上方输入并勾选，或点「选择 / 上传」填入空行
        </div>
      )}
      {result && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 6,
            border: `1px solid ${result.success ? themeTokens.tabActiveBorder : themeTokens.statusWarning}`,
            background: themeTokens.workspacePanelSubtleBackground,
            fontSize: 13,
            color: result.success ? themeTokens.textPrimary : themeTokens.statusWarning,
            lineHeight: 1.6,
          }}
        >
          {result.error && result.items.length === 0 ? (
            <>生成失败：{result.error}</>
          ) : (
            <>
              {result.success
                ? `全部生成成功（${result.items.length}）`
                : `部分/全部失败（成功 ${result.items.filter((i) => i.success).length}/${result.items.length}）`}
              {result.items.map((item, idx) => (
                <div key={`${item.mdPath ?? 'item'}-${idx}`} style={{ marginTop: 8 }}>
                  {item.success ? (
                    <>
                      ✓ {item.mdPath ?? `第 ${idx + 1} 个`}
                      {item.pageSizeMm ? (
                        <>
                          <br />
                          页尺寸：{item.pageSizeMm.widthMm} × {item.pageSizeMm.heightMm} mm
                          {item.pageSizeMm.widthMm <= 210
                            ? '（仍是 A4 宽：请完全退出并重启桌面端后再选「超宽」）'
                            : null}
                        </>
                      ) : null}
                      {item.pdfPath ? (
                        <>
                          <br />
                          输出：{item.pdfPath}
                        </>
                      ) : null}
                    </>
                  ) : (
                    <>
                      ✗ {item.mdPath ?? `第 ${idx + 1} 个`}
                      <br />
                      {item.error ?? '未知错误'}
                    </>
                  )}
                </div>
              ))}
            </>
          )}
        </div>
      )}
      {!electronApi?.generateMdPdf && (
        <p style={{ marginTop: 12, fontSize: 12, color: themeTokens.statusWarning }}>
          当前为浏览器预览模式，无法写入本地 PDF。请使用 Electron 桌面应用（yarn dev）打开本页签。
        </p>
      )}
    </section>
  );
}
