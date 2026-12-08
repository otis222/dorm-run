/**
 * 雙人（揪朋友一起還債）：先完成的人在夥伴完成時補發，總數要跟「一次用 duo 結算」一樣。
 */
import {
  duoAcceptPlan,
  duoTaskKind,
  duoTopUp,
  invitableTask,
  invitePartnerCheck,
  invitePartnerLimit,
  isFullCompletion,
  settleTask,
} from './rules';

describe('duoTaskKind', () => {
  it('binds walking first, then workout, then stairs; meal swap cannot be duo', () => {
    expect(duoTaskKind(['meal_swap', 'home_workout'])).toBe('home_workout');
    expect(duoTaskKind(['stairs', 'steps'])).toBe('steps');
    expect(duoTaskKind(['meal_swap'])).toBeNull();
  });
});

describe('isFullCompletion', () => {
  const base = { kind: 'steps' as const, repayPoints: 4 };
  it('only counts completed tasks that reached the target', () => {
    expect(isFullCompletion({ ...base, status: 'completed', progress: { steps: 4000 } })).toBe(
      true,
    );
    expect(isFullCompletion({ ...base, status: 'completed', progress: { steps: 2500 } })).toBe(
      false,
    );
    expect(isFullCompletion({ ...base, status: 'accepted', progress: { steps: 9000 } })).toBe(
      false,
    );
  });
});

describe('duoTopUp', () => {
  it('docs/03 雙人範例：先完成 40 EXP，夥伴完成時補 40 → 共 80', () => {
    const first = settleTask({ debt: 4, earned: 4 });
    expect(first).toMatchObject({ applied: 4, newDebt: 0, exp: 40 });
    const top = duoTopUp({ debt: first.newDebt, earned: 4 });
    expect(top).toMatchObject({ applied: 0, overRepay: 2, exp: 40 });
  });

  it('solo + top-up always equals one duo settlement (no new debt in between)', () => {
    for (let debt = 0; debt <= 15; debt++) {
      for (let earned = 1; earned <= 8; earned++) {
        const duo = settleTask({ debt, earned, duo: true });
        const solo = settleTask({ debt, earned });
        const top = duoTopUp({ debt: solo.newDebt, earned });
        expect(solo.exp + top.exp).toBe(duo.exp);
        expect(top.newDebt).toBe(duo.newDebt);
        expect(solo.applied + top.applied).toBe(duo.applied);
      }
    }
  });

  it('never makes debt negative and gives nothing without progress', () => {
    expect(duoTopUp({ debt: 1, earned: 4 })).toMatchObject({
      applied: 1,
      newDebt: 0,
      overRepay: 1,
    });
    expect(duoTopUp({ debt: 5, earned: 0 }).exp).toBe(0);
  });
});

describe('invitePartnerCheck／invitableTask（已接的任務再邀朋友）', () => {
  const now = Date.parse('2026-12-09T12:00:00+08:00');
  const later = new Date(now + 3_600_000).toISOString();
  const earlier = new Date(now - 60_000).toISOString();
  const task = (
    kind: 'steps' | 'home_workout' | 'stairs' | 'meal_swap',
    extra: { status?: string; deadlineAt?: string; partnerId?: string | null } = {},
  ) => ({
    kind,
    status: extra.status ?? 'accepted',
    deadlineAt: extra.deadlineAt ?? later,
    postponed: false,
    partnerId: extra.partnerId ?? null,
  });

  it('進行中、沒人一起的走路／跟練／樓梯可以邀', () => {
    expect(invitePartnerCheck(task('steps'), now)).toEqual({ ok: true });
    expect(invitePartnerCheck(task('home_workout'), now)).toEqual({ ok: true });
    expect(invitePartnerCheck(task('stairs'), now)).toEqual({ ok: true });
  });

  it('飲食替代不能雙人', () => {
    expect(invitePartnerCheck(task('meal_swap'), now)).toEqual({ ok: false, error: 'bad_partner' });
  });

  it('已經有人一起 → already_paired', () => {
    expect(invitePartnerCheck(task('steps', { partnerId: 'f1' }), now)).toEqual({
      ok: false,
      error: 'already_paired',
    });
  });

  it('過期或已完成 → not_active', () => {
    expect(invitePartnerCheck(task('steps', { deadlineAt: earlier }), now)).toEqual({
      ok: false,
      error: 'not_active',
    });
    expect(invitePartnerCheck(task('steps', { status: 'completed' }), now)).toEqual({
      ok: false,
      error: 'not_active',
    });
  });

  it('挑第一個能邀的：走路 > 跟練 > 樓梯，跳過已經有人一起的', () => {
    const list = [
      task('meal_swap'),
      task('stairs'),
      task('home_workout'),
      task('steps', { partnerId: 'f1' }),
    ];
    expect(invitableTask(list, now)?.kind).toBe('home_workout');
    expect(invitableTask([task('meal_swap'), task('steps', { partnerId: 'f1' })], now)).toBeNull();
  });
});

describe('invitePartnerLimit（邀請不洗版）', () => {
  it('同一人待回覆 → duplicate（不再建一筆）', () => {
    expect(invitePartnerLimit([{ toId: 'a', status: 'pending' }], 'a')).toBe('duplicate');
  });
  it('婉拒過這個任務 → 不能再邀', () => {
    expect(invitePartnerLimit([{ toId: 'a', status: 'declined' }], 'a')).toBe('invite_limit');
  });
  it('同時待回覆已經 3 位 → 第 4 位不行；有人回覆後名額回來', () => {
    const three = ['a', 'b', 'c'].map((toId) => ({ toId, status: 'pending' }));
    expect(invitePartnerLimit(three, 'd')).toBe('invite_limit');
    expect(invitePartnerLimit([...three.slice(0, 2), { toId: 'c', status: 'expired' }], 'd')).toBe(
      'ok',
    );
  });
  it('過期的邀請可以重邀', () => {
    expect(invitePartnerLimit([{ toId: 'a', status: 'expired' }], 'a')).toBe('ok');
  });
});

describe('duoAcceptPlan（接受邀請也守每日運動上限，docs/03 §9-11）', () => {
  const workout = {
    kind: 'home_workout' as const,
    target: { sets: 3 },
    repayPoints: 6,
    title: '居家跟練 3 組',
  };
  const stairs = {
    kind: 'stairs' as const,
    target: { floors: 20 },
    repayPoints: 4,
    title: '爬樓梯 20 層',
  };
  const walk = {
    kind: 'steps' as const,
    target: { steps: 6000 },
    repayPoints: 6,
    title: '走路 6,000 步',
  };

  it('今天還沒做 → 照原任務', () => {
    expect(duoAcceptPlan(workout, {})).toEqual({ ok: true, ...workout });
  });
  it('跟練只剩 1 組 → 縮成 1 組、2 點、標題跟著改', () => {
    expect(duoAcceptPlan(workout, { sets: 2 })).toEqual({
      ok: true,
      target: { sets: 1 },
      repayPoints: 2,
      title: '居家跟練 1 組',
    });
  });
  it('跟練做滿 3 組 → exercise_full，不能疊到 6 組', () => {
    expect(duoAcceptPlan(workout, { sets: 3 })).toEqual({ ok: false, error: 'exercise_full' });
  });
  it('樓梯只剩 1 點 → 5 層', () => {
    expect(duoAcceptPlan(stairs, { stairsPoints: 3 })).toEqual({
      ok: true,
      target: { floors: 5 },
      repayPoints: 1,
      title: '爬樓梯 5 層',
    });
    expect(duoAcceptPlan(stairs, { stairsPoints: 4 })).toEqual({
      ok: false,
      error: 'exercise_full',
    });
  });
  it('走路沒有每日上限 → 照原任務', () => {
    expect(duoAcceptPlan(walk, { sets: 3, stairsPoints: 4 })).toEqual({ ok: true, ...walk });
  });
});
