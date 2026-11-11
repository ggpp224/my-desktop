/* AI 生成 By Peng.Guo */
/**
 * Upsource：批量 Accept 当前用户作为 Reviewer 且尚未 Accept 的 open review。
 * RPC：getCurrentUser / getReviews / updateParticipantInReview
 */
import { config } from '../config/default.js';

/** Upsource RoleInReview：Reviewer */
export const UPSOURCE_ROLE_REVIEWER = 2;
/** ParticipantState：Unread */
export const UPSOURCE_STATE_UNREAD = 1;
/** ParticipantState：Read（已读未 Accept） */
export const UPSOURCE_STATE_READ = 2;
/** ParticipantState：Accepted */
export const UPSOURCE_STATE_ACCEPTED = 3;

export type UpsourceReviewId = { projectId: string; reviewId: string };

export type UpsourceParticipant = {
  userId: string;
  role: number;
  state: number;
};

export type UpsourceReviewSummary = {
  reviewId: UpsourceReviewId;
  title?: string;
  participants?: UpsourceParticipant[];
};

export type AcceptUpsourceReviewsOptions = {
  /** 仅列举待 Accept，不调用 updateParticipantInReview */
  dryRun?: boolean;
  /** 最多 Accept 条数（安全阀）；默认不限制 */
  maxAccept?: number;
  onProgress?: (message: string) => void;
};

export type UpsourceNeedReviewItem = {
  reviewId: string;
  projectId: string;
  title: string;
  url: string;
  /** Unread / Read */
  myState: 'unread' | 'read' | 'unknown';
};

export type ListUpsourceNeedReviewOptions = {
  /** 最多返回条数；默认全部 */
  maxResults?: number;
  onProgress?: (message: string) => void;
};

export type ListUpsourceNeedReviewResult = {
  success: boolean;
  query: string;
  userId: string;
  login?: string;
  totalMatched: number;
  pendingCount: number;
  skippedAlreadyAccepted: number;
  skippedNotReviewer: number;
  reviews: UpsourceNeedReviewItem[];
  error?: string;
};

export type AcceptUpsourceReviewsResult = {
  success: boolean;
  query: string;
  userId: string;
  login?: string;
  totalMatched: number;
  pendingCount: number;
  acceptedCount: number;
  skippedAlreadyAccepted: number;
  skippedNotReviewer: number;
  dryRun: boolean;
  accepted: Array<{ reviewId: string; projectId: string; title: string }>;
  failed: Array<{ reviewId: string; projectId: string; error: string }>;
  error?: string;
};

function resolveUpsourceConfig(): {
  baseUrl: string;
  username: string;
  password: string;
  query: string;
  pageSize: number;
} {
  const baseUrl = (config.upsource.baseUrl || '').trim().replace(/\/$/, '');
  const username = (config.upsource.username || config.jira.username || '').trim();
  const password = (config.upsource.password || config.jira.password || '').trim();
  const query = (config.upsource.acceptQuery || 'state: open and reviewer: me').trim();
  const pageSize = Math.max(1, Math.min(500, config.upsource.acceptPageSize || 100));
  return { baseUrl, username, password, query, pageSize };
}

function authHeader(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`, 'utf-8').toString('base64')}`;
}

async function upsourceRpc<T>(
  baseUrl: string,
  auth: string,
  method: string,
  params: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`${baseUrl}/~rpc/${method}`, {
    method: 'POST',
    headers: {
      Authorization: auth,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(params),
  });
  const text = await res.text();
  let json: { result?: T; error?: { message?: string; code?: number } };
  try {
    json = JSON.parse(text) as typeof json;
  } catch {
    throw new Error(`Upsource ${method} 响应非 JSON（HTTP ${res.status}）`);
  }
  if (!res.ok) {
    throw new Error(`Upsource ${method} HTTP ${res.status}: ${json.error?.message || text.slice(0, 200)}`);
  }
  if (json.error) {
    throw new Error(`Upsource ${method}: ${json.error.message || JSON.stringify(json.error)}`);
  }
  return json.result as T;
}

/** 当前用户是否应以 Reviewer 身份对该 review 点 Accept */
export function shouldAcceptAsReviewer(
  participants: UpsourceParticipant[] | undefined,
  userId: string
): { accept: boolean; reason: 'pending' | 'already_accepted' | 'not_reviewer' | 'concern' } {
  const mine = (participants ?? []).find((p) => p.userId === userId);
  if (!mine || mine.role !== UPSOURCE_ROLE_REVIEWER) {
    return { accept: false, reason: 'not_reviewer' };
  }
  if (mine.state === UPSOURCE_STATE_ACCEPTED) {
    return { accept: false, reason: 'already_accepted' };
  }
  /** Rejected / Raise concern */
  if (mine.state === 4) {
    return { accept: false, reason: 'concern' };
  }
  if (mine.state === UPSOURCE_STATE_UNREAD || mine.state === UPSOURCE_STATE_READ) {
    return { accept: true, reason: 'pending' };
  }
  /** 未知 state：偏保守，不自动 Accept */
  return { accept: false, reason: 'not_reviewer' };
}

export function buildUpdateParticipantBody(reviewId: UpsourceReviewId): {
  reviewId: UpsourceReviewId;
  state: number;
} {
  return { reviewId, state: UPSOURCE_STATE_ACCEPTED };
}

export function buildUpsourceReviewUrl(baseUrl: string, reviewId: UpsourceReviewId): string {
  const root = baseUrl.replace(/\/$/, '');
  return `${root}/${encodeURIComponent(reviewId.projectId)}/review/${encodeURIComponent(reviewId.reviewId)}`;
}

export function resolveMyReviewerStateLabel(
  participants: UpsourceParticipant[] | undefined,
  userId: string
): UpsourceNeedReviewItem['myState'] {
  const mine = (participants ?? []).find((p) => p.userId === userId && p.role === UPSOURCE_ROLE_REVIEWER);
  if (!mine) return 'unknown';
  if (mine.state === UPSOURCE_STATE_UNREAD) return 'unread';
  if (mine.state === UPSOURCE_STATE_READ) return 'read';
  return 'unknown';
}

async function listAllReviews(
  baseUrl: string,
  auth: string,
  query: string,
  pageSize: number,
  onProgress?: (message: string) => void
): Promise<{ reviews: UpsourceReviewSummary[]; totalMatched: number }> {
  const reviews: UpsourceReviewSummary[] = [];
  let skip = 0;
  let totalMatched = 0;
  let hasMore = true;
  while (hasMore) {
    onProgress?.(`正在拉取指派给我的 review… 已取 ${reviews.length} 条`);
    const page = await upsourceRpc<{
      reviews?: UpsourceReviewSummary[];
      hasMore?: boolean;
      totalCount?: number;
    }>(baseUrl, auth, 'getReviews', { limit: pageSize, skip, query });
    const batch = page.reviews ?? [];
    if (typeof page.totalCount === 'number') totalMatched = page.totalCount;
    reviews.push(...batch);
    hasMore = Boolean(page.hasMore) && batch.length > 0;
    skip += batch.length;
    if (batch.length === 0) break;
    /** 防御：异常 hasMore 死循环 */
    if (skip > 50_000) break;
  }
  return { reviews, totalMatched: totalMatched || reviews.length };
}

type PendingReviewerCollection =
  | {
      ok: true;
      baseUrl: string;
      auth: string;
      query: string;
      userId: string;
      login?: string;
      totalMatched: number;
      pending: UpsourceReviewSummary[];
      skippedAlreadyAccepted: number;
      skippedNotReviewer: number;
    }
  | {
      ok: false;
      query: string;
      error: string;
    };

async function collectPendingReviewerReviews(
  onProgress?: (message: string) => void
): Promise<PendingReviewerCollection> {
  const { baseUrl, username, password, query, pageSize } = resolveUpsourceConfig();
  if (!baseUrl) {
    return { ok: false, query, error: 'Upsource 地址未配置：请设置 UPSOURCE_BASE_URL。' };
  }
  if (!username || !password) {
    return {
      ok: false,
      query,
      error:
        'Upsource 认证信息缺失：请配置 UPSOURCE_USERNAME/UPSOURCE_PASSWORD，或回退使用 JIRA_USERNAME/JIRA_PASSWORD。',
    };
  }

  const auth = authHeader(username, password);
  onProgress?.('正在获取当前 Upsource 用户…');
  const me = await upsourceRpc<{ userId: string; login?: string; name?: string }>(
    baseUrl,
    auth,
    'getCurrentUser',
    {}
  );
  const userId = me.userId;
  const { reviews, totalMatched } = await listAllReviews(baseUrl, auth, query, pageSize, onProgress);

  let skippedAlreadyAccepted = 0;
  let skippedNotReviewer = 0;
  const pending: UpsourceReviewSummary[] = [];
  for (const review of reviews) {
    const decision = shouldAcceptAsReviewer(review.participants, userId);
    if (decision.accept) pending.push(review);
    else if (decision.reason === 'already_accepted') skippedAlreadyAccepted += 1;
    else skippedNotReviewer += 1;
  }

  return {
    ok: true,
    baseUrl,
    auth,
    query,
    userId,
    login: me.login,
    totalMatched,
    pending,
    skippedAlreadyAccepted,
    skippedNotReviewer,
  };
}

function toNeedReviewItem(baseUrl: string, userId: string, review: UpsourceReviewSummary): UpsourceNeedReviewItem {
  return {
    reviewId: review.reviewId.reviewId,
    projectId: review.reviewId.projectId,
    title: review.title ?? '',
    url: buildUpsourceReviewUrl(baseUrl, review.reviewId),
    myState: resolveMyReviewerStateLabel(review.participants, userId),
  };
}

/** 列出需要我 Review（Reviewer 且尚未 Accept）的 open 条目 */
export async function listUpsourceNeedReview(
  options: ListUpsourceNeedReviewOptions = {}
): Promise<ListUpsourceNeedReviewResult> {
  const { maxResults, onProgress } = options;
  const collected = await collectPendingReviewerReviews(onProgress);
  if (!collected.ok) {
    return {
      success: false,
      query: collected.query,
      userId: '',
      totalMatched: 0,
      pendingCount: 0,
      skippedAlreadyAccepted: 0,
      skippedNotReviewer: 0,
      reviews: [],
      error: collected.error,
    };
  }

  const limited =
    typeof maxResults === 'number' && Number.isFinite(maxResults) && maxResults >= 0
      ? collected.pending.slice(0, Math.floor(maxResults))
      : collected.pending;

  onProgress?.(`待我 Review：${collected.pending.length} 条（查询匹配 ${collected.totalMatched}）`);
  return {
    success: true,
    query: collected.query,
    userId: collected.userId,
    login: collected.login,
    totalMatched: collected.totalMatched,
    pendingCount: collected.pending.length,
    skippedAlreadyAccepted: collected.skippedAlreadyAccepted,
    skippedNotReviewer: collected.skippedNotReviewer,
    reviews: limited.map((r) => toNeedReviewItem(collected.baseUrl, collected.userId, r)),
  };
}

/** 自动 Accept 所有「open + reviewer:me」且本人尚未 Accept 的条目 */
export async function acceptAssignedUpsourceReviews(
  options: AcceptUpsourceReviewsOptions = {}
): Promise<AcceptUpsourceReviewsResult> {
  const { dryRun = false, maxAccept, onProgress } = options;
  const collected = await collectPendingReviewerReviews(onProgress);
  if (!collected.ok) {
    return {
      success: false,
      query: collected.query,
      userId: '',
      totalMatched: 0,
      pendingCount: 0,
      acceptedCount: 0,
      skippedAlreadyAccepted: 0,
      skippedNotReviewer: 0,
      dryRun,
      accepted: [],
      failed: [],
      error: collected.error,
    };
  }

  const toAccept =
    typeof maxAccept === 'number' && Number.isFinite(maxAccept) && maxAccept >= 0
      ? collected.pending.slice(0, Math.floor(maxAccept))
      : collected.pending;

  const accepted: AcceptUpsourceReviewsResult['accepted'] = [];
  const failed: AcceptUpsourceReviewsResult['failed'] = [];

  if (dryRun) {
    onProgress?.(`dry-run：待 Accept ${toAccept.length} 条（共匹配 ${collected.totalMatched}）`);
    for (const review of toAccept) {
      accepted.push({
        reviewId: review.reviewId.reviewId,
        projectId: review.reviewId.projectId,
        title: review.title ?? '',
      });
    }
    return {
      success: true,
      query: collected.query,
      userId: collected.userId,
      login: collected.login,
      totalMatched: collected.totalMatched,
      pendingCount: collected.pending.length,
      acceptedCount: 0,
      skippedAlreadyAccepted: collected.skippedAlreadyAccepted,
      skippedNotReviewer: collected.skippedNotReviewer,
      dryRun: true,
      accepted,
      failed,
    };
  }

  for (let i = 0; i < toAccept.length; i += 1) {
    const review = toAccept[i]!;
    const id = review.reviewId;
    onProgress?.(`Accept ${i + 1}/${toAccept.length}：${id.reviewId}`);
    try {
      await upsourceRpc(
        collected.baseUrl,
        collected.auth,
        'updateParticipantInReview',
        buildUpdateParticipantBody(id)
      );
      accepted.push({
        reviewId: id.reviewId,
        projectId: id.projectId,
        title: review.title ?? '',
      });
    } catch (err) {
      failed.push({
        reviewId: id.reviewId,
        projectId: id.projectId,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    success: failed.length === 0,
    query: collected.query,
    userId: collected.userId,
    login: collected.login,
    totalMatched: collected.totalMatched,
    pendingCount: collected.pending.length,
    acceptedCount: accepted.length,
    skippedAlreadyAccepted: collected.skippedAlreadyAccepted,
    skippedNotReviewer: collected.skippedNotReviewer,
    dryRun: false,
    accepted,
    failed,
  };
}
