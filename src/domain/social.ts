/**
 * 動態牆的純邏輯（反應的樂觀更新、能不能按 🤨）。不可 import React Native。
 */
import type { BoardEntry, Post, ReactionKind } from './types';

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
