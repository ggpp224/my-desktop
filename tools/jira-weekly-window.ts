/* AI 生成 By Peng.Guo */
/**
 * 周报 Jira 时间窗：按「周一 00:00 — 下周一 00:00」在指定 IANA 时区内计算，
 * 避免依赖 Jira 的 startOfWeek/endOfWeek（美历周、周六为一周结束等）与中文业务周不一致。
 */

export type WeeklyWindowBounds = {
  /** 本周一 00:00 该时区墙钟所对应的 UTC 时刻 */
  start: Date;
  /** 下周一 00:00 该时区墙钟所对应的 UTC 时刻 */
  end: Date;
};

type YmdHm = { y: number; mon: number; d: number; h: number; min: number };

function extractYmdHmInTz(utcMillis: number, timeZone: string): YmdHm {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const m: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(utcMillis))) {
    if (p.type === 'literal') continue;
    m[p.type] = parseInt(p.value, 10);
  }
  return { y: m.year, mon: m.month, d: m.day, h: m.hour, min: m.minute };
}

export function extractYmdInTz(d: Date, timeZone: string): { y: number; m: number; d: number } {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const m: Record<string, number> = {};
  for (const p of f.formatToParts(d)) {
    if (p.type === 'literal') continue;
    m[p.type] = parseInt(p.value, 10);
  }
  return { y: m.year, m: m.month, d: m.day };
}

/** 在 timeZone 下将墙钟 y-mon-d hh:mm 解析为 UTC Date（线性扫描，避免引入时区库）。 */
export function findUtcForWallTime(y: number, mon: number, d: number, hh: number, minute: number, timeZone: string): Date {
  const start = Date.UTC(y, mon - 1, d - 2, 0, 0, 0, 0);
  const end = Date.UTC(y, mon - 1, d + 3, 0, 0, 0, 0);
  for (let t = start; t <= end; t += 60_000) {
    const p = extractYmdHmInTz(t, timeZone);
    if (p.y === y && p.mon === mon && p.d === d && p.h === hh && p.min === minute) {
      return new Date(t);
    }
  }
  throw new Error(`无法解析 ${timeZone} 本地时间 ${y}-${mon}-${d} ${String(hh).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
}

function getWeekdayMon0Sun6InTz(now: Date, timeZone: string): number {
  const w = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(now);
  const map: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const v = map[w];
  if (v === undefined) throw new Error(`无法识别星期缩写: ${w}`);
  return v;
}

function addCalendarDays(y: number, m: number, d: number, deltaDays: number, timeZone: string): { y: number; m: number; d: number } {
  const noon = findUtcForWallTime(y, m, d, 12, 0, timeZone);
  return extractYmdInTz(new Date(noon.getTime() + deltaDays * 86_400_000), timeZone);
}

/** 当前时刻所在「业务周」：周一 00:00～下周一 00:00（均按 timeZone 墙钟）。 */
export function getMondayWeekBoundsInTimeZone(now: Date, timeZone: string): WeeklyWindowBounds {
  const { y, m, d } = extractYmdInTz(now, timeZone);
  const wd = getWeekdayMon0Sun6InTz(now, timeZone);
  const monday = addCalendarDays(y, m, d, -wd, timeZone);
  const nextMonday = addCalendarDays(monday.y, monday.m, monday.d, 7, timeZone);
  return {
    start: findUtcForWallTime(monday.y, monday.m, monday.d, 0, 0, timeZone),
    end: findUtcForWallTime(nextMonday.y, nextMonday.m, nextMonday.d, 0, 0, timeZone),
  };
}

/** Jira 常用字面量：yyyy/MM/dd HH:mm（与 JQL 示例一致）。 */
export function formatJiraDateTimeInZone(d: Date, timeZone: string): string {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(
    f.formatToParts(d).filter((x) => x.type !== 'literal').map((x) => [x.type, x.value]),
  ) as { year: string; month: string; day: string; hour: string; minute: string };
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
}

/** 业务时区下的日历季度（Q1=1–3 月，Q2=4–6 月，Q3=7–9 月，Q4=10–12 月）。 */
export function getCalendarQuarterInTimeZone(now: Date, timeZone: string): { year: number; quarter: number } {
  const { y, m } = extractYmdInTz(now, timeZone);
  return { year: y, quarter: Math.ceil(m / 3) };
}

/** 当前日期所在季度页标题：YYYY-QN。 */
export function formatCalendarQuarterTitleInTimeZone(now: Date, timeZone: string): string {
  const { year, quarter } = getCalendarQuarterInTimeZone(now, timeZone);
  return `${year}-Q${quarter}`;
}

/** 业务时区下的 yymmdd（与 wiki 周页标题一致）。 */
export function formatYyMmDdInTimeZone(now: Date, timeZone: string): string {
  const { y, m, d } = extractYmdInTz(now, timeZone);
  return formatYmdAsYyMmDd(y, m, d);
}

function formatYmdAsYyMmDd(y: number, m: number, d: number): string {
  return `${String(y % 100).padStart(2, '0')}${String(m).padStart(2, '0')}${String(d).padStart(2, '0')}`;
}

/** 解析 wiki 周标题 yymmdd（按 2000+yy，与现网周页一致）。 */
function parseWikiYyMmDd(value: string): { y: number; m: number; d: number } | null {
  const m = value.trim().match(/^(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const y = 2000 + Number(m[1]);
  const mon = Number(m[2]);
  const d = Number(m[3]);
  if (mon < 1 || mon > 12 || d < 1 || d > 31) return null;
  return { y, m: mon, d };
}

/** wiki 周页标题：本周一～本周日（yymmdd-yymmdd，与 Jira 业务周一致）。 */
export function formatWikiWeekRangeTitleInTimeZone(now: Date, timeZone: string): string {
  const { start } = getMondayWeekBoundsInTimeZone(now, timeZone);
  const monday = extractYmdInTz(start, timeZone);
  const sunday = addCalendarDays(monday.y, monday.m, monday.d, 6, timeZone);
  return `${formatYmdAsYyMmDd(monday.y, monday.m, monday.d)}-${formatYmdAsYyMmDd(sunday.y, sunday.m, sunday.d)}`;
}

/** wiki 下周页标题：下周一～下周日（日历意义上的下周）。 */
export function formatNextWikiWeekRangeTitleInTimeZone(now: Date, timeZone: string): string {
  const { end: nextMondayStart } = getMondayWeekBoundsInTimeZone(now, timeZone);
  return formatWikiWeekRangeTitleInTimeZone(nextMondayStart, timeZone);
}

/**
 * 由已有周页标题推算「紧接着的下一周」标题（连续周，避免按日历跳周）。
 * 例：260824-260830 → 260831-260906
 */
export function formatWikiWeekRangeTitleAfterWeekTitle(weekRangeTitle: string, timeZone: string): string | null {
  const match = weekRangeTitle.trim().match(/^(\d{6})-(\d{6})$/);
  if (!match) return null;
  const start = parseWikiYyMmDd(match[1]);
  if (!start) return null;
  const nextMon = addCalendarDays(start.y, start.m, start.d, 7, timeZone);
  const nextSun = addCalendarDays(nextMon.y, nextMon.m, nextMon.d, 6, timeZone);
  return `${formatYmdAsYyMmDd(nextMon.y, nextMon.m, nextMon.d)}-${formatYmdAsYyMmDd(nextSun.y, nextSun.m, nextSun.d)}`;
}

/**
 * 两个周标题周一之间相隔几周（后者相对前者）。
 * 同周为 0；无法解析或跨度异常时返回 null。
 */
export function countWikiWeekStartsBetween(
  earlierWeekTitle: string,
  laterWeekTitle: string,
  timeZone: string,
): number | null {
  const a = earlierWeekTitle.trim().match(/^(\d{6})-/);
  const b = laterWeekTitle.trim().match(/^(\d{6})-/);
  if (!a || !b) return null;
  const startA = parseWikiYyMmDd(a[1]);
  const startB = parseWikiYyMmDd(b[1]);
  if (!startA || !startB) return null;
  const noonA = findUtcForWallTime(startA.y, startA.m, startA.d, 12, 0, timeZone);
  const noonB = findUtcForWallTime(startB.y, startB.m, startB.d, 12, 0, timeZone);
  const diffDays = Math.round((noonB.getTime() - noonA.getTime()) / 86_400_000);
  if (!Number.isFinite(diffDays)) return null;
  return Math.round(diffDays / 7);
}

/** 由周页标题的周一日期确定所属季度标题（YYYY-QN）。 */
export function formatQuarterTitleForWikiWeekRange(weekRangeTitle: string, timeZone: string): string | null {
  const match = weekRangeTitle.trim().match(/^(\d{6})-(\d{6})$/);
  if (!match) return null;
  const start = parseWikiYyMmDd(match[1]);
  if (!start) return null;
  const noon = findUtcForWallTime(start.y, start.m, start.d, 12, 0, timeZone);
  const { year, quarter } = getCalendarQuarterInTimeZone(noon, timeZone);
  return `${year}-Q${quarter}`;
}

export function buildWeeklyReportDuringClause(timeZone: string, now = new Date()): string {
  const { start, end } = getMondayWeekBoundsInTimeZone(now, timeZone);
  const a = formatJiraDateTimeInZone(start, timeZone);
  const b = formatJiraDateTimeInZone(end, timeZone);
  return `during ("${a}", "${b}")`;
}
