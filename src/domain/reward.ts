import { isFullCompletion, levelProgress } from './rules';
import type { TaskResult } from './types';

/** 完成任務後「開禮物盒」要顯示的內容（純資料；畫面在 components/reward） */
export type RewardSummary = {
  /** 這次拿到的 EXP */
  exp: number;
  /** 兩人都完成（還款 ×1.5）→「雙倍獎勵」 */
  duo: boolean;
  /** 這次抵掉的債點（能量模式一律 0） */
  repaid: number;
  /** 這次把債全部還清 */
  cleared: boolean;
  /** 完成後的等級（伺服器回傳） */
  level: number;
  leveledUp: boolean;
  /** 離下一級還差多少 EXP */
  toNext: number;
  /** 本級進度 0–1 */
  progress: number;
};

/**
 * 只有「完整完成、有拿到 EXP」才開禮物盒；「先還一部分」維持原本的亮片，留一點想做完的動力。
 * 能量模式完成任務也拿得到（只顯示 EXP，不提債）。
 */
export function hasReward(result: Pick<TaskResult, 'task' | 'settlement'>): boolean {
  return isFullCompletion(result.task) && result.settlement.exp > 0;
}

export function rewardSummary(
  result: Pick<TaskResult, 'settlement' | 'gameState' | 'exp' | 'level' | 'leveledUp'>,
  { energy = false }: { energy?: boolean } = {},
): RewardSummary {
  const { settlement } = result;
  const p = levelProgress(result.exp);
  const repaid = energy ? 0 : settlement.applied;
  return {
    exp: settlement.exp,
    duo: settlement.breakdown.duo > 0,
    repaid,
    cleared: repaid > 0 && result.gameState.debtPoints === 0,
    // 等級用伺服器給的（跟升級頁一致），進度條用 rules 算
    level: result.level,
    leveledUp: result.leveledUp,
    toNext: p.needed - p.into,
    progress: p.needed > 0 ? p.into / p.needed : 0,
  };
}
