/* AI 生成 By Peng.Guo */
/**
 * Grafana MCP streamable-http 客户端（产品侧 Adapter）。
 * 只负责 initialize / tools/call，不把远端全部 tools 灌进 Agent schema。
 */

export type GrafanaMcpClientOptions = {
  url: string;
  token: string;
  timeoutMs?: number;
  /** 可选覆盖 fetch（测试用） */
  fetchImpl?: typeof fetch;
};

export type GrafanaMcpToolCallResult = {
  /** tools/call 原始 result（通常含 content[]） */
  raw: unknown;
  /** 从 content[].text 拼出的文本；若是 JSON 则尽量 parse 到 parsedJson */
  text: string;
  parsedJson: unknown | null;
  isError: boolean;
};

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function parseSseOrJson(body: string): unknown {
  const trimmed = body.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return JSON.parse(trimmed);
  }
  const dataLines = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  if (dataLines.length === 0) {
    throw new Error(`Grafana MCP 响应无法解析: ${trimmed.slice(0, 200)}`);
  }
  return JSON.parse(dataLines[dataLines.length - 1]!);
}

function extractTextContent(result: unknown): { text: string; isError: boolean } {
  if (!result || typeof result !== 'object') {
    return { text: String(result ?? ''), isError: false };
  }
  const obj = result as { content?: unknown; isError?: unknown };
  const isError = obj.isError === true;
  const content = obj.content;
  if (!Array.isArray(content)) {
    return { text: JSON.stringify(result), isError };
  }
  const parts: string[] = [];
  for (const item of content) {
    if (!item || typeof item !== 'object') continue;
    const text = (item as { text?: unknown }).text;
    if (typeof text === 'string' && text.length > 0) parts.push(text);
  }
  return { text: parts.join('\n'), isError };
}

function tryParseJson(text: string): unknown | null {
  const t = text.trim();
  if (!t) return null;
  if (!(t.startsWith('{') || t.startsWith('['))) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

export class GrafanaMcpClient {
  private readonly url: string;
  private readonly token: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: GrafanaMcpClientOptions) {
    this.url = trimSlash(options.url);
    this.token = options.token.trim();
    this.timeoutMs = Math.max(3000, options.timeoutMs ?? 60_000);
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private authHeaders(sessionId?: string): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    };
    if (sessionId) headers['Mcp-Session-Id'] = sessionId;
    return headers;
  }

  private async postJson(
    payload: Record<string, unknown>,
    sessionId?: string
  ): Promise<{ data: unknown; sessionId?: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: this.authHeaders(sessionId),
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const nextSession =
        response.headers.get('mcp-session-id') ??
        response.headers.get('Mcp-Session-Id') ??
        sessionId;
      const body = await response.text();
      if (!response.ok) {
        throw new Error(`Grafana MCP HTTP ${response.status}: ${body.slice(0, 300) || response.statusText}`);
      }
      if (!body.trim()) {
        return { data: null, sessionId: nextSession || undefined };
      }
      return { data: parseSseOrJson(body), sessionId: nextSession || undefined };
    } finally {
      clearTimeout(timer);
    }
  }

  /** 一次会话：initialize → notifications/initialized → tools/call */
  async callTool(name: string, args: Record<string, unknown> = {}): Promise<GrafanaMcpToolCallResult> {
    if (!this.token) {
      throw new Error('Grafana MCP Token 缺失：请在 .env 配置 GRAFANA_MCP_TOKEN。');
    }
    if (!this.url) {
      throw new Error('Grafana MCP URL 缺失：请在 .env 配置 GRAFANA_MCP_URL。');
    }

    const init = await this.postJson({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'ai-dev-control-center', version: '0.1.0' },
      },
    });
    const sessionId = init.sessionId;
    await this.postJson({ jsonrpc: '2.0', method: 'notifications/initialized' }, sessionId);

    const call = await this.postJson(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name, arguments: args },
      },
      sessionId
    );

    const rpc = call.data as { result?: unknown; error?: { message?: string } } | null;
    if (rpc && typeof rpc === 'object' && rpc.error) {
      throw new Error(rpc.error.message || 'Grafana MCP tools/call 失败');
    }
    const raw = rpc && typeof rpc === 'object' ? rpc.result : call.data;
    const { text, isError } = extractTextContent(raw);
    return {
      raw,
      text,
      parsedJson: tryParseJson(text),
      isError,
    };
  }
}
