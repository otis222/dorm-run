import { MealError } from '@/data/repos/errors';

import { issueFromError, mealIssueOf, retryKindOf } from './issue';

const q = (
  over: Partial<{ stage: 'create' | 'analyze'; photoUri: string | null; lastError: string | null }>,
) => ({
  stage: 'create' as const,
  photoUri: 'file:///a.jpg',
  lastError: null,
  ...over,
});

describe('mealIssueOf (F04：上傳失敗／辨識失敗／沒有結果分清楚)', () => {
  it('queued photo: uploading, then upload failed', () => {
    expect(mealIssueOf(null, q({}))).toBe('uploading');
    expect(mealIssueOf(null, q({ lastError: 'Network request failed' }))).toBe('upload');
  });

  it('created but not analyzed yet: in progress, connection, daily limit', () => {
    expect(mealIssueOf({ status: 'analyzing' }, q({ stage: 'analyze' }))).toBeNull();
    expect(mealIssueOf({ status: 'analyzing' }, q({ stage: 'analyze', lastError: 'x' }))).toBe(
      'connection',
    );
    expect(
      mealIssueOf({ status: 'analyzing' }, q({ stage: 'analyze', lastError: 'daily_limit' })),
    ).toBe('daily_limit');
  });

  it('manual meal without photo waiting offline is a connection issue, not an upload one', () => {
    expect(mealIssueOf(null, q({ photoUri: null }))).toBeNull();
    expect(mealIssueOf(null, q({ photoUri: null, lastError: 'offline' }))).toBe('connection');
  });

  it('server says failed: vision service error vs no result', () => {
    expect(mealIssueOf({ status: 'failed' }, undefined, 'ai_failed')).toBe('ai_failed');
    expect(mealIssueOf({ status: 'failed' }, undefined, 'no_result')).toBe('no_result');
    // 重開 App 後記憶體沒有原因 → 當作沒有辨識結果
    expect(mealIssueOf({ status: 'failed' }, undefined)).toBe('no_result');
  });

  it('stuck in analyzing on the server shows the last recorded reason', () => {
    expect(mealIssueOf({ status: 'analyzing' }, undefined)).toBeNull();
    expect(mealIssueOf({ status: 'analyzing' }, undefined, 'ai_failed')).toBe('ai_failed');
    expect(mealIssueOf({ status: 'ready' }, undefined, 'ai_failed')).toBeNull();
  });

  it('maps errors to reasons', () => {
    expect(issueFromError(new MealError('provider'))).toBe('ai_failed');
    expect(issueFromError(new MealError('not_found'))).toBe('ai_failed');
    expect(issueFromError(new MealError('daily_limit'))).toBe('daily_limit');
    expect(issueFromError(new TypeError('Network request failed'))).toBe('connection');
  });

  it('retry goes to the queue while queued, otherwise asks the server to analyze again', () => {
    expect(retryKindOf('upload', { queued: true, hasCloudPhoto: false })).toBe('queue');
    expect(retryKindOf('connection', { queued: true, hasCloudPhoto: true })).toBe('queue');
    expect(retryKindOf('connection', { queued: false, hasCloudPhoto: true })).toBe('analyze');
    expect(retryKindOf('ai_failed', { queued: false, hasCloudPhoto: true })).toBe('analyze');
    expect(retryKindOf('no_result', { queued: false, hasCloudPhoto: false })).toBeNull();
    expect(retryKindOf('daily_limit', { queued: true, hasCloudPhoto: true })).toBeNull();
    expect(retryKindOf(null, { queued: false, hasCloudPhoto: true })).toBeNull();
  });
});
