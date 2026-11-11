/* AI 生成 By Peng.Guo */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  UPSOURCE_ROLE_REVIEWER,
  UPSOURCE_STATE_ACCEPTED,
  UPSOURCE_STATE_READ,
  UPSOURCE_STATE_UNREAD,
  buildUpdateParticipantBody,
  buildUpsourceReviewUrl,
  resolveMyReviewerStateLabel,
  shouldAcceptAsReviewer,
} from '../upsource-tool.js';

const ME = 'user-me';

describe('shouldAcceptAsReviewer', () => {
  it('Reviewer + Unread → 应 Accept', () => {
    const r = shouldAcceptAsReviewer(
      [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: UPSOURCE_STATE_UNREAD }],
      ME
    );
    assert.deepEqual(r, { accept: true, reason: 'pending' });
  });

  it('Reviewer + Read → 应 Accept', () => {
    const r = shouldAcceptAsReviewer(
      [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: UPSOURCE_STATE_READ }],
      ME
    );
    assert.deepEqual(r, { accept: true, reason: 'pending' });
  });

  it('已 Accepted → 跳过', () => {
    const r = shouldAcceptAsReviewer(
      [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: UPSOURCE_STATE_ACCEPTED }],
      ME
    );
    assert.deepEqual(r, { accept: false, reason: 'already_accepted' });
  });

  it('Raise concern(state=4) → 跳过', () => {
    const r = shouldAcceptAsReviewer(
      [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: 4 }],
      ME
    );
    assert.deepEqual(r, { accept: false, reason: 'concern' });
  });

  it('仅 Author/Watcher → 跳过', () => {
    assert.equal(
      shouldAcceptAsReviewer([{ userId: ME, role: 1, state: UPSOURCE_STATE_READ }], ME).reason,
      'not_reviewer'
    );
    assert.equal(
      shouldAcceptAsReviewer([{ userId: ME, role: 3, state: UPSOURCE_STATE_READ }], ME).reason,
      'not_reviewer'
    );
  });

  it('不在 participants → 跳过', () => {
    assert.equal(shouldAcceptAsReviewer([], ME).reason, 'not_reviewer');
  });
});

describe('buildUpdateParticipantBody', () => {
  it('state 为 Accepted(3)', () => {
    assert.deepEqual(
      buildUpdateParticipantBody({ projectId: 'CC-LOWCODE', reviewId: 'CC-LOWCODE-CR-1' }),
      {
        reviewId: { projectId: 'CC-LOWCODE', reviewId: 'CC-LOWCODE-CR-1' },
        state: UPSOURCE_STATE_ACCEPTED,
      }
    );
  });
});

describe('buildUpsourceReviewUrl / resolveMyReviewerStateLabel', () => {
  it('拼出项目 review URL', () => {
    assert.equal(
      buildUpsourceReviewUrl('https://review.rd.chanjet.com', {
        projectId: 'CC-LOWCODE',
        reviewId: 'CC-LOWCODE-CR-4182',
      }),
      'https://review.rd.chanjet.com/CC-LOWCODE/review/CC-LOWCODE-CR-4182'
    );
  });

  it('映射 Unread / Read', () => {
    assert.equal(
      resolveMyReviewerStateLabel(
        [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: UPSOURCE_STATE_UNREAD }],
        ME
      ),
      'unread'
    );
    assert.equal(
      resolveMyReviewerStateLabel(
        [{ userId: ME, role: UPSOURCE_ROLE_REVIEWER, state: UPSOURCE_STATE_READ }],
        ME
      ),
      'read'
    );
  });
});
