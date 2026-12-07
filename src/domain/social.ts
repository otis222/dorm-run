/**
 * 動態牆的純邏輯（反應的樂觀更新、能不能按 🤨）。不可 import React Native。
 */
import type {
  AudienceEntry,
  BoardEntry,
  CheerKind,
  Friend,
  Post,
  ReactionKind,
  TaskKind,
  TaskProgress,
  TaskTarget,
} from './types';
import { progressAmount, targetAmount } from './rules';

/** 顯示順序：👍 讚、😂 笑、🔥 加油、👀 圍觀、🤨 質疑 */
export const REACTION_KINDS: readonly ReactionKind[] = ['like', 'lol', 'fire', 'watching', 'sus'];

/**
 * 🤨 質疑：發文者吐槽強度 ≥ 1 才能按（0＝不給吐槽，伺服器 RLS 也會擋），而且不能質疑自己。
 * 其他反應任何看得到貼文的人都能按。
 */
export function canReact(post: Post, kind: ReactionKind, myId: string | undefined): boolean {
  if (kind !== 'sus') return true;
  return post.author.id !== myId && post.author.roastLevel >= 1;
}

/** 按／收回一個反應後的貼文（畫面先更新，伺服器失敗再還原） */
export function applyReaction(post: Post, kind: ReactionKind, on: boolean): Post {
  const mine = post.myReactions.includes(kind);
  if (on === mine) return post;
  const n = Math.max(0, (post.reactions[kind] ?? 0) + (on ? 1 : -1));
  return {
    ...post,
    reactions: { ...post.reactions, [kind]: n },
    myReactions: on ? [...post.myReactions, kind] : post.myReactions.filter((k) => k !== kind),
  };
}

/** 好友列表裡把某人的 ☆ 換成 close（☆ 的樂觀更新；找不到就原樣回傳） */
export function withCloseFlag(
  list: Friend[] | undefined,
  userId: string,
  close: boolean,
): Friend[] | undefined {
  if (!list?.some((f) => f.id === userId)) return list;
  return list.map((f) => (f.id === userId ? { ...f, isClose: close } : f));
}

/**
 * 排名（跟 SQL rank() 一樣）：分數高的在前，同分同名次、下一名跳號；同分照暱稱排。
 */
export function rankEntries(entries: readonly Omit<BoardEntry, 'rank'>[]): BoardEntry[] {
  const sorted = [...entries].sort(
    (a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName, 'zh-Hant'),
  );
  return sorted.map((e) => ({ ...e, rank: 1 + sorted.filter((x) => x.score > e.score).length }));
}

/** 膨脹榜的分數 → 膨脹度（畫面只顯示「膨脹 N 級」，不顯示債的點數） */
export const puffFromScore = (score: number): number => Math.floor(score / 100);

// ---------------------------------------------------------------------------
// F3 圍觀＋加油（跟 supabase/migrations/0011_cheers.sql 同步）
// ---------------------------------------------------------------------------

/** 顯示順序：🔥 加油、👏 拍手、💪 衝 */
export const CHEER_KINDS: readonly CheerKind[] = ['fire', 'clap', 'muscle'];

/** 每位好友對同一個任務最多送幾次加油（0011 send_cheer） */
export const CHEER_LIMIT = 3;

/** 「正在圍觀」的有效時間：10 分鐘沒再打開圍觀頁就不算 */
export const WATCH_WINDOW_MS = 10 * 60_000;

/** 只有會動的任務可以圍觀（飲食替代不是「正在動」） */
export const WATCHABLE_KINDS: readonly TaskKind[] = ['steps', 'home_workout', 'stairs'];

export const cheersLeft = (used: number): number => Math.max(0, CHEER_LIMIT - used);

/** 好友看到的百分比一階幾 %（太細會讓人從步數變化反推目標＝債點） */
export const WATCH_PERCENT_STEP = 10;

/** 0–100 的百分比捨去成 10% 一階（100 只在真的做完時出現） */
export const stepPercent = (percent: number): number =>
  Math.floor(Math.max(0, Math.min(100, percent)) / WATCH_PERCENT_STEP) * WATCH_PERCENT_STEP;

/** 好友看到的完成百分比 0–100（10% 一階、無條件捨去）；0013 private.task_percent 同一套 */
export function taskPercent(kind: TaskKind, progress: TaskProgress, target: TaskTarget): number {
  const goal = targetAmount(target);
  if (goal <= 0) return 0;
  return stepPercent((100 * progressAmount(kind, progress)) / goal);
}

/**
 * 任務主人這邊：誰正在看（只算 10 分鐘內打開過圍觀頁的人，同一人一次；
 * 很久以前送過加油的人不算「正在看」）、收到哪些加油（舊到新）
 */
export function summarizeAudience(entries: readonly AudienceEntry[]): {
  watchers: AudienceEntry['person'][];
  cheers: AudienceEntry[];
} {
  const seen = new Map<string, AudienceEntry['person']>();
  for (const e of entries) {
    if (e.type === 'watch' && !seen.has(e.person.id)) seen.set(e.person.id, e.person);
  }
  return {
    watchers: [...seen.values()],
    cheers: entries.filter((e) => e.type === 'cheer'),
  };
}
