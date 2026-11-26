import type { SupabaseClient, User } from '@supabase/supabase-js';

import type {
  AvatarConfig,
  BodyProfile,
  GameState,
  Profile,
  RoastLevel,
  Session,
  WeightLog,
} from '@/domain/types';
import { isAvatarConfig } from '@/domain/avatar';

import type { Repos } from '../types';

// ---- DB row 型別（snake_case，對應 0001_init.sql） ----
type ProfileRow = {
  id: string;
  handle: string;
  display_name: string;
  avatar: AvatarConfig | Record<string, never> | null;
  level: number;
  exp: number;
  roast_level: number;
  share_puff: boolean;
  join_puff_board: boolean;
  created_at: string;
};

type BodyRow = {
  user_id: string;
  height_cm: number | string;
  sex: BodyProfile['sex'];
  birth_year: number | null;
  activity_level: BodyProfile['activityLevel'];
  goal_mode: BodyProfile['goalMode'];
  target_weight_kg: number | string | null;
  updated_at: string;
};

type WeightRow = { id: string; weight_kg: number | string; logged_at: string };

type GameRow = {
  debt_points: number;
  puff_level: number;
  health_score: number;
  streak_days: number;
  updated_at: string;
};

// numeric 欄位 PostgREST 可能回傳字串
const num = (v: number | string): number => (typeof v === 'number' ? v : Number(v));

const toSession = (user: User): Session => ({ userId: user.id, email: user.email ?? null });

const toProfile = (r: ProfileRow): Profile => ({
  id: r.id,
  handle: r.handle,
  displayName: r.display_name,
  avatar: isAvatarConfig(r.avatar) ? r.avatar : null,
  level: r.level,
  exp: r.exp,
  roastLevel: Math.min(2, Math.max(0, r.roast_level)) as RoastLevel,
  sharePuff: r.share_puff,
  joinPuffBoard: r.join_puff_board,
  createdAt: r.created_at,
});

const toBody = (r: BodyRow): BodyProfile => ({
  userId: r.user_id,
  heightCm: num(r.height_cm),
  sex: r.sex,
  birthYear: r.birth_year,
  activityLevel: r.activity_level,
  goalMode: r.goal_mode,
  targetWeightKg: r.target_weight_kg == null ? null : num(r.target_weight_kg),
  updatedAt: r.updated_at,
});

const toWeight = (r: WeightRow): WeightLog => ({
  id: r.id,
  weightKg: num(r.weight_kg),
  loggedAt: r.logged_at,
});

const toGame = (r: GameRow): GameState => ({
  debtPoints: r.debt_points,
  puffLevel: Math.min(3, Math.max(0, r.puff_level)) as GameState['puffLevel'],
  healthScore: r.health_score,
  streakDays: r.streak_days,
  updatedAt: r.updated_at,
});

export function createSupabaseRepos(getClient: () => SupabaseClient): Repos {
  const db = () => getClient();

  async function requireUserId(): Promise<string> {
    const { data, error } = await db().auth.getSession();
    if (error) throw error;
    const id = data.session?.user.id;
    if (!id) throw new Error('尚未登入');
    return id;
  }

  return {
    mode: 'supabase',

    auth: {
      async getSession() {
        const { data, error } = await db().auth.getSession();
        if (error) throw error;
        return data.session ? toSession(data.session.user) : null;
      },
      onChange(listener) {
        const { data } = db().auth.onAuthStateChange((_event, session) => {
          listener(session ? toSession(session.user) : null);
        });
        return () => data.subscription.unsubscribe();
      },
      async signUp({ email, password }) {
        const { data, error } = await db().auth.signUp({ email, password });
        if (error) throw error;
        // Supabase 需關閉 email 確認，否則這裡不會有 session（見 PROGRESS「人類待辦」）
        if (!data.session) throw new Error('註冊成功，但需要先完成 email 確認才能登入');
        return toSession(data.session.user);
      },
      async signIn({ email, password }) {
        const { data, error } = await db().auth.signInWithPassword({ email, password });
        if (error) throw error;
        return toSession(data.user);
      },
      async signOut() {
        const { error } = await db().auth.signOut();
        if (error) throw error;
      },
    },

    profile: {
      async getMe() {
        const { data: s } = await db().auth.getSession();
        const id = s.session?.user.id;
        if (!id) return null;
        const { data, error } = await db()
          .from('profiles')
          .select('*')
          .eq('id', id)
          .maybeSingle<ProfileRow>();
        if (error) throw error;
        return data ? toProfile(data) : null;
      },
      async upsertMe(input) {
        const id = await requireUserId();
        // 只送 App 有權限寫的欄位（level／exp 由伺服器寫；update 不可帶 id）
        const fields = {
          handle: input.handle,
          display_name: input.displayName,
          ...(input.avatar !== undefined && { avatar: input.avatar ?? {} }),
          ...(input.roastLevel !== undefined && { roast_level: input.roastLevel }),
          ...(input.sharePuff !== undefined && { share_puff: input.sharePuff }),
          ...(input.joinPuffBoard !== undefined && { join_puff_board: input.joinPuffBoard }),
        };
        const existing = await db().from('profiles').select('id').eq('id', id).maybeSingle();
        if (existing.error) throw existing.error;
        const query = existing.data
          ? db().from('profiles').update(fields).eq('id', id)
          : db()
              .from('profiles')
              .insert({ id, ...fields });
        const { data, error } = await query.select('*').single<ProfileRow>();
        if (error) throw error;
        return toProfile(data);
      },
      async isHandleAvailable(handle) {
        const { data, error } = await db()
          .from('profiles')
          .select('id')
          .eq('handle', handle.toLowerCase())
          .maybeSingle<{ id: string }>();
        if (error) throw error;
        if (!data) return true;
        const { data: s } = await db().auth.getSession();
        return data.id === s.session?.user.id;
      },
    },

    body: {
      async getBody() {
        const { data: s } = await db().auth.getSession();
        const id = s.session?.user.id;
        if (!id) return null;
        const { data, error } = await db()
          .from('body_profiles')
          .select('*')
          .eq('user_id', id)
          .maybeSingle<BodyRow>();
        if (error) throw error;
        return data ? toBody(data) : null;
      },
      async saveBody(input) {
        const userId = await requireUserId();
        const { data, error } = await db()
          .from('body_profiles')
          .upsert({
            user_id: userId,
            height_cm: input.heightCm,
            sex: input.sex,
            birth_year: input.birthYear,
            activity_level: input.activityLevel,
            goal_mode: input.goalMode,
            target_weight_kg: input.targetWeightKg,
            updated_at: new Date().toISOString(),
          })
          .select('*')
          .single<BodyRow>();
        if (error) throw error;
        return toBody(data);
      },
      async logWeight(weightKg) {
        const userId = await requireUserId();
        const { data, error } = await db()
          .from('weight_logs')
          .insert({ user_id: userId, weight_kg: weightKg })
          .select('id, weight_kg, logged_at')
          .single<WeightRow>();
        if (error) throw error;
        return toWeight(data);
      },
      async latestWeight() {
        const { data: s } = await db().auth.getSession();
        const id = s.session?.user.id;
        if (!id) return null;
        const { data, error } = await db()
          .from('weight_logs')
          .select('id, weight_kg, logged_at')
          .eq('user_id', id)
          .order('logged_at', { ascending: false })
          .limit(1)
          .maybeSingle<WeightRow>();
        if (error) throw error;
        return data ? toWeight(data) : null;
      },
    },

    game: {
      async getState() {
        const { data: s } = await db().auth.getSession();
        const id = s.session?.user.id;
        if (!id) return null;
        const { data, error } = await db()
          .from('game_state')
          .select('debt_points, puff_level, health_score, streak_days, updated_at')
          .eq('user_id', id)
          .maybeSingle<GameRow>();
        if (error) throw error;
        return data ? toGame(data) : null;
      },
    },
  };
}
