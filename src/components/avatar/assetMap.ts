// ⚠️ 自動產生，請勿手改：node scripts/gen-placeholders.mjs

export const avatarAssets = {
  platform_basic: require('../../../assets/avatar/platform_basic.png') as number,
  platform_rainbow: require('../../../assets/avatar/platform_rainbow.png') as number,
  platform_gold: require('../../../assets/avatar/platform_gold.png') as number,
  platform_star: require('../../../assets/avatar/platform_star.png') as number,
} as const;

export const spriteAssets = {
  sprite_idle: require('../../../assets/sprite/sprite_idle.png') as number,
  sprite_ok: require('../../../assets/sprite/sprite_ok.png') as number,
  sprite_proud: require('../../../assets/sprite/sprite_proud.png') as number,
  sprite_cheer: require('../../../assets/sprite/sprite_cheer.png') as number,
  sprite_full: require('../../../assets/sprite/sprite_full.png') as number,
  sprite_oily: require('../../../assets/sprite/sprite_oily.png') as number,
  sprite_sugary: require('../../../assets/sprite/sprite_sugary.png') as number,
  sprite_late: require('../../../assets/sprite/sprite_late.png') as number,
  sprite_energy: require('../../../assets/sprite/sprite_energy.png') as number,
  sprite_sleepy: require('../../../assets/sprite/sprite_sleepy.png') as number,
} as const;

export const appleAssets = {
  apple_0_whole: require('../../../assets/apple/apple_0_whole.png') as number,
  apple_1_bite: require('../../../assets/apple/apple_1_bite.png') as number,
  apple_2_healthy: require('../../../assets/apple/apple_2_healthy.png') as number,
} as const;

export const movesAssets = {
  move_march: require('../../../assets/moves/move_march.png') as number,
  move_jack_low: require('../../../assets/moves/move_jack_low.png') as number,
  move_squat: require('../../../assets/moves/move_squat.png') as number,
  move_lunge: require('../../../assets/moves/move_lunge.png') as number,
  move_plank: require('../../../assets/moves/move_plank.png') as number,
  move_climber: require('../../../assets/moves/move_climber.png') as number,
  move_leg_raise: require('../../../assets/moves/move_leg_raise.png') as number,
  move_stretch: require('../../../assets/moves/move_stretch.png') as number,
} as const;

export const mealAssets = {
  sample_bento: require('../../../assets/meal/sample_bento.png') as number,
  sample_mcd: require('../../../assets/meal/sample_mcd.png') as number,
  sample_boba: require('../../../assets/meal/sample_boba.png') as number,
  sample_chicken: require('../../../assets/meal/sample_chicken.png') as number,
  sample_buffet: require('../../../assets/meal/sample_buffet.png') as number,
  sample_salad: require('../../../assets/meal/sample_salad.png') as number,
  sample_not_food: require('../../../assets/meal/sample_not_food.png') as number,
} as const;

export type AvatarAssetName = keyof typeof avatarAssets;
export type SpriteAssetName = keyof typeof spriteAssets;
export type AppleAssetName = keyof typeof appleAssets;
export type MoveAssetName = keyof typeof movesAssets;
export type MealAssetName = keyof typeof mealAssets;
