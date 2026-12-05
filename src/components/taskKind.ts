import type { IconName } from '@/components/ui/Icon';
import type { TaskKind } from '@/domain/types';
import type { Tone } from '@/theme/tokens';

/** 還債任務種類的圖示（S07 主頁、S11、S12、F3 圍觀共用） */
export const TASK_KIND_ICON: Record<TaskKind, IconName> = {
  steps: 'walk',
  home_workout: 'yoga',
  stairs: 'stairs',
  meal_swap: 'food-apple-outline',
};

/** 還債任務種類的粉彩色（圖示方塊、進度環） */
export const TASK_KIND_TONE: Record<TaskKind, Extract<Tone, 'sky' | 'rose' | 'butter' | 'mint'>> = {
  steps: 'sky',
  home_workout: 'rose',
  stairs: 'butter',
  meal_swap: 'mint',
};
