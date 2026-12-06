/**
 * Demo 版圍觀＋加油（F3）：示範好友正在走路／跟練／爬樓梯（DEMO_WATCH，模擬另一支手機），
 * 我接了會動的任務之後示範好友會來看、送加油（DEMO_AUDIENCE）。規則跟 0011 一樣：
 * 好友、沒封鎖、對方開「讓好友看見膨脹與還債進度」、每位好友對同一個任務最多 3 次。
 */
import { CHEER_LIMIT, WATCHABLE_KINDS, cheersLeft, stepPercent } from '@/domain/social';
import type { AudienceEntry, WatchDetail, WatchTarget } from '@/domain/types';

import { CheerError } from '../errors';
import type { CheersRepo } from '../types';
import { DEMO_AUDIENCE, DEMO_FRIENDS, DEMO_WATCH } from './seed';
import { settleDemoSocial } from './social';
import { loadDemoState, mutateDemo, type DemoState } from './store';

const tick = () => new Promise<void>((r) => setTimeout(r, 120));

/** 百分比從這一刻開始慢慢變多（每次開 App 重新算，模擬好友正在動） */
const ANCHOR = Date.now();

const watchId = (handle: string) => `demo-watch-${handle}`;

/** 我看得到的示範好友任務（好友、沒封鎖、對方開分享） */
function visibleTargets(s: DemoState, now: number): (WatchTarget & { watchers: number })[] {
  if (!s.session) return [];
  const social = settleDemoSocial(s.social, now);
  const friends = new Set(social.friends.map((f) => f.userId));
  const blocked = new Set(social.blocked.map((b) => b.userId));
  return DEMO_WATCH.flatMap((seed) => {
    const p = DEMO_FRIENDS[seed.friend];
    if (!p || !p.sharePuff || !friends.has(p.id) || blocked.has(p.id)) return [];
    const taskId = watchId(p.handle);
    const minutes = (now - ANCHOR) / 60_000;
    const percent = stepPercent(Math.min(seed.cap, seed.startPercent + minutes * seed.perMinute));
    return [
      {
        taskId,
        person: {
          id: p.id,
          handle: p.handle,
          displayName: p.displayName,
          avatar: p.avatar,
          level: p.level,
        },
        kind: seed.kind,
        percent,
        deadlineAt: new Date(ANCHOR + seed.hoursLeft * 3_600_000).toISOString(),
        myCheers: s.cheersSent.filter((c) => c.taskId === taskId).length,
        watchers: seed.otherWatchers + 1,
      },
    ];
  });
}

export function createDemoCheers(): CheersRepo {
  return {
    async watching() {
      await tick();
      return visibleTargets(await loadDemoState(), Date.now()).map((x): WatchTarget => ({
        taskId: x.taskId,
        person: x.person,
        kind: x.kind,
        percent: x.percent,
        deadlineAt: x.deadlineAt,
        myCheers: x.myCheers,
      }));
    },

    async watch(taskId) {
      await tick();
      const found = visibleTargets(await loadDemoState(), Date.now()).find(
        (x) => x.taskId === taskId,
      );
      if (!found) throw new CheerError('not_watchable');
      const detail: WatchDetail = found;
      return detail;
    },

    async send(taskId, kind) {
      await tick();
      return mutateDemo((s) => {
        const target = visibleTargets(s, Date.now()).find((x) => x.taskId === taskId);
        if (!target) throw new CheerError('not_watchable');
        if (target.myCheers >= CHEER_LIMIT) throw new CheerError('cheer_limit');
        return {
          state: {
            ...s,
            cheersSent: [...s.cheersSent, { taskId, kind, at: new Date().toISOString() }],
          },
          value: cheersLeft(target.myCheers + 1),
        };
      });
    },

    async audience(taskId) {
      await tick();
      const s = await loadDemoState();
      const now = Date.now();
      const task = s.tasks.find((x) => x.id === taskId);
      if (!s.session || !s.me?.sharePuff || !task?.acceptedAt) return [];
      if (task.status !== 'accepted' || !WATCHABLE_KINDS.includes(task.kind)) return [];
      if (task.deadlineAt && Date.parse(task.deadlineAt) <= now) return [];
      const social = settleDemoSocial(s.social, now);
      const friends = new Set(social.friends.map((f) => f.userId));
      const blocked = new Set(social.blocked.map((b) => b.userId));
      const start = Date.parse(task.acceptedAt);
      const out: AudienceEntry[] = [];
      for (const e of DEMO_AUDIENCE) {
        const p = DEMO_FRIENDS[e.friend];
        if (!p || !friends.has(p.id) || blocked.has(p.id)) continue;
        const at = start + e.afterMs;
        if (at > now) continue;
        const person = { id: p.id, displayName: p.displayName, avatar: p.avatar };
        // 在看的人：示範好友一直開著圍觀頁（last_seen＝現在，所以一直在 10 分鐘內）
        if (e.type === 'watch') {
          out.push({ type: 'watch', person, cheer: null, at: new Date(now).toISOString() });
        } else if (e.cheer) {
          out.push({ type: 'cheer', person, cheer: e.cheer, at: new Date(at).toISOString() });
        }
      }
      return out.sort((a, b) => a.at.localeCompare(b.at));
    },

    subscribe(onCheer) {
      // 沒有 Realtime：每 2 秒叫一次，讓任務頁重抓觀眾（示範加油是照時間冒出來的）
      const id = setInterval(onCheer, 2_000);
      return () => clearInterval(id);
    },
  };
}
