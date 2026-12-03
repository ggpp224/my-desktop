/* AI 生成 By Peng.Guo */
import type {
  CommandStatsAggregatedResponse,
  CommandStatsBySourceResponse,
  CommandStatsTimelineResponse,
} from '../../domain/stats/models';

export type StatsQueryParams = {
  days?: number;
  from?: string;
  to?: string;
  source?: string;
  limit?: number;
};

function buildQuery(params: StatsQueryParams): string {
  const q = new URLSearchParams();
  if (params.from && params.to) {
    q.set('from', params.from);
    q.set('to', params.to);
  } else if (params.days != null) {
    q.set('days', String(params.days));
  }
  if (params.source) q.set('source', params.source);
  if (params.limit != null) q.set('limit', String(params.limit));
  const s = q.toString();
  return s ? `?${s}` : '';
}

async function throwStatsHttpError(res: Response, label: string): Promise<never> {
  let detail = '';
  try {
    const body = (await res.json()) as { error?: string };
    if (body?.error) detail = body.error;
  } catch {
    /* ignore non-JSON */
  }
  const hint =
    /NODE_MODULE_VERSION|re-compiling|npm rebuild/i.test(detail)
      ? '（Node 升级后请在项目根执行 npm rebuild better-sqlite3，然后重启应用）'
      : '';
  throw new Error(
    detail ? `${label}: ${res.status} — ${detail}${hint}` : `${label}: ${res.status}${hint}`
  );
}

export async function fetchCommandStats(
  apiBase: string,
  params: StatsQueryParams
): Promise<CommandStatsAggregatedResponse> {
  const res = await fetch(`${apiBase}/stats/commands${buildQuery(params)}`);
  if (!res.ok) await throwStatsHttpError(res, '统计请求失败');
  return res.json() as Promise<CommandStatsAggregatedResponse>;
}

export async function fetchCommandStatsTimeline(
  apiBase: string,
  params: StatsQueryParams
): Promise<CommandStatsTimelineResponse> {
  const res = await fetch(`${apiBase}/stats/commands/timeline${buildQuery(params)}`);
  if (!res.ok) await throwStatsHttpError(res, '时间序列请求失败');
  return res.json() as Promise<CommandStatsTimelineResponse>;
}

export async function fetchCommandStatsBySource(
  apiBase: string,
  params: StatsQueryParams
): Promise<CommandStatsBySourceResponse> {
  const res = await fetch(`${apiBase}/stats/commands/by-source${buildQuery(params)}`);
  if (!res.ok) await throwStatsHttpError(res, '来源统计请求失败');
  return res.json() as Promise<CommandStatsBySourceResponse>;
}
