/**
 * Demo 版雷達：我的位置存在本機（一樣先模糊、60 分鐘失效）；
 * 示範好友（小星星、阿誠，變成好友後的小凱）在「我分享的位置」附近分享（模擬另一支手機）。
 */
import {
  CAMPUS_CENTER,
  cleanSteps,
  fuzz,
  isPresenceActive,
  isValidLatLng,
  sessionExpiresAt,
} from '@/domain/presence';
import type { FriendPresence, Presence } from '@/domain/types';

import type { PresenceRepo } from '../types';
import { DEMO_PRESENCE } from './seed';
import { demoPerson, settleDemoSocial, toPublic } from './social';
import { loadDemoState, mutateDemo, updateDemoState } from './store';

const tick = () => new Promise<void>((r) => setTimeout(r, 120));

export function createDemoPresence(): PresenceRepo {
  return {
    async getMine() {
      const s = await loadDemoState();
      if (!s.session || !s.presence) return null;
      return isPresenceActive(s.presence.expiresAt, Date.now()) ? s.presence : null;
    },

    async share({ lat, lng, status, todaySteps, expiresAt }) {
      if (!isValidLatLng({ lat, lng })) throw new Error('bad_location');
      await tick();
      return mutateDemo((s) => {
        if (!s.session) throw new Error('尚未登入');
        const now = Date.now();
        const p = fuzz({ lat, lng });
        const presence: Presence = {
          lat: p.lat,
          lng: p.lng,
          status,
          todaySteps: cleanSteps(todaySteps),
          updatedAt: new Date(now).toISOString(),
          expiresAt: sessionExpiresAt(expiresAt, now),
        };
        return { state: { ...s, presence }, value: presence };
      });
    },

    async stop() {
      await updateDemoState((s) => ({ ...s, presence: null }));
    },

    async listFriends() {
      await tick();
      const s = await loadDemoState();
      if (!s.session) return [];
      const now = Date.now();
      const social = settleDemoSocial(s.social, now);
      const friends = new Set(social.friends.map((f) => f.userId));
      const blocked = new Set(social.blocked.map((b) => b.userId));
      const mine = s.presence && isPresenceActive(s.presence.expiresAt, now) ? s.presence : null;
      const anchor = mine ?? CAMPUS_CENTER;
      return DEMO_PRESENCE.flatMap((seed): FriendPresence[] => {
        const person = demoPerson(seed.userId);
        if (!person || !friends.has(seed.userId) || blocked.has(seed.userId)) return [];
        const pos = fuzz({ lat: anchor.lat + seed.dLat, lng: anchor.lng + seed.dLng });
        return [
          {
            ...pos,
            status: seed.status,
            todaySteps: seed.todaySteps,
            updatedAt: new Date(now - seed.agoMin * 60_000).toISOString(),
            expiresAt: new Date(now + (60 - seed.agoMin) * 60_000).toISOString(),
            person: toPublic(person),
          },
        ];
      });
    },
  };
}
