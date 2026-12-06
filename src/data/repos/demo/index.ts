import { normalizeAvatar } from '@/domain/avatar';
import { isValidHandle } from '@/domain/onboarding';
import { age, bmi, effectiveGoalMode, taipeiYear } from '@/domain/rules';
import type { GameState, Profile, Session } from '@/domain/types';

import type { Repos } from '../types';
import { createDemoCheers } from './cheers';
import { createDemoGame } from './game';
import { createDemoMeals } from './meals';
import {
  DEMO_EMAIL,
  DEMO_USER_ID,
  TAKEN_HANDLES,
  initialDemoComments,
  initialDemoEvents,
  initialDemoPosts,
  initialDemoReactions,
  initialDemoSocial,
} from './seed';
import { createDemoEvents } from './events';
import { createDemoPresence } from './presence';
import { createDemoSocial } from './social';
import { loadDemoState, resetDemoState, updateDemoState } from './store';

/** 模擬網路延遲，讓載入狀態在 Demo 也看得到 */
const tick = () => new Promise<void>((r) => setTimeout(r, 120));
const now = () => new Date().toISOString();

const listeners = new Set<(s: Session | null) => void>();
const emit = (s: Session | null) => listeners.forEach((l) => l(s));

function requireSession(session: Session | null): Session {
  if (!session) throw new Error('尚未登入');
  return session;
}

const initialGame = (): GameState => ({
  debtPoints: 0,
  puffLevel: 0,
  healthScore: 70,
  streakDays: 0,
  updatedAt: now(),
});

export function createDemoRepos(): Repos {
  const demoGame = createDemoGame();

  async function signInDemo(email: string): Promise<Session> {
    await tick();
    const session: Session = { userId: DEMO_USER_ID, email: email || DEMO_EMAIL };
    await updateDemoState((s) => ({ ...s, session }));
    emit(session);
    return session;
  }

  return {
    mode: 'demo',

    auth: {
      async getSession() {
        return (await loadDemoState()).session;
      },
      onChange(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      // Demo：任何帳密都能進，資料都存在本機；登入會回到同一個角色
      // 註冊＝全新的示範使用者（清掉本機的角色與身體資料）
      async signUp({ email }) {
        await updateDemoState((s) => ({
          ...s,
          me: null,
          body: null,
          weights: [],
          game: null,
          tasks: [],
          activity: [],
          stepClaims: [],
          lastScheduleAt: null,
          social: initialDemoSocial(),
          posts: initialDemoPosts(),
          reactions: initialDemoReactions(),
          comments: initialDemoComments(),
          responded: [],
          invites: [],
          duos: [],
          presence: null,
          events: initialDemoEvents(),
        }));
        return signInDemo(email);
      },
      signIn: ({ email }) => signInDemo(email),
      async signOut() {
        await updateDemoState((s) => ({ ...s, session: null }));
        emit(null);
      },
    },

    profile: {
      async getMe() {
        const s = await loadDemoState();
        if (!s.session || !s.me) return null;
        // 舊版本存的頭像沒有 outfit → 補預設
        return { ...s.me, avatar: normalizeAvatar(s.me.avatar) };
      },
      async upsertMe(input) {
        await tick();
        if (!isValidHandle(input.handle)) throw new Error('handle 格式不符');
        const next = await updateDemoState((s) => {
          const session = requireSession(s.session);
          const me: Profile = {
            id: session.userId,
            level: s.me?.level ?? 1,
            exp: s.me?.exp ?? 0,
            roastLevel: s.me?.roastLevel ?? 1,
            sharePuff: s.me?.sharePuff ?? true,
            joinPuffBoard: s.me?.joinPuffBoard ?? false,
            createdAt: s.me?.createdAt ?? now(),
            ...input,
            avatar: input.avatar ?? s.me?.avatar ?? null,
          };
          // 對應 DB trigger：建立 profile 時自動建立 game_state
          return { ...s, me, game: s.game ?? initialGame() };
        });
        return next.me as Profile;
      },
      async isHandleAvailable(handle) {
        await tick();
        const s = await loadDemoState();
        return isValidHandle(handle) && (!TAKEN_HANDLES.has(handle) || s.me?.handle === handle);
      },
    },

    body: {
      async getBody() {
        const s = await loadDemoState();
        return s.session ? s.body : null;
      },
      async saveBody(input) {
        await tick();
        const next = await updateDemoState((s) => ({
          ...s,
          body: { ...input, userId: requireSession(s.session).userId, updatedAt: now() },
        }));
        if (!next.body) throw new Error('demo: saveBody failed');
        return next.body;
      },
      async logWeight(weightKg) {
        await tick();
        const log = { id: `w_${Date.now()}`, weightKg, loggedAt: now() };
        await updateDemoState((s) => {
          requireSession(s.session);
          // 體重更新後若進入能量模式（BMI < 18.5 或未滿 18 歲），清零既有債與膨脹
          const energy =
            s.body !== null &&
            effectiveGoalMode(
              s.body.goalMode,
              bmi(s.body.heightCm, weightKg),
              age(s.body.birthYear, taipeiYear(Date.now())),
            ) === 'energy';
          const game: GameState | null =
            energy && s.game && s.game.debtPoints > 0
              ? { ...s.game, debtPoints: 0, puffLevel: 0, updatedAt: now() }
              : s.game;
          return { ...s, weights: [log, ...s.weights], game };
        });
        return log;
      },
      async latestWeight() {
        const s = await loadDemoState();
        return s.session ? (s.weights[0] ?? null) : null;
      },
    },

    game: demoGame.game,
    activity: demoGame.activity,
    meals: createDemoMeals(),
    social: createDemoSocial(),
    presence: createDemoPresence(),
    cheers: createDemoCheers(),
    events: createDemoEvents(),

    dev: {
      ...demoGame.dev,
      async reset() {
        await resetDemoState();
        emit(null);
      },
    },
  };
}
