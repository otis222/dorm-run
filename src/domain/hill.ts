/**
 * 食物小山舞台（S07／S10／S12，2026-12-12 同學回饋）：角色腳下疊幾層食物。
 * 看的是「目前還債點」、不是這一餐多油，所以還債、04:00 減半都會讓小山變矮。純函式，不可 import React Native。
 */
import { TOTAL_DEBT_CAP } from './rules';

export const HILL_MAX_LAYERS = 5;
/** 每 3 點一層（總債上限 15 點＝5 層） */
export const HILL_POINTS_PER_LAYER = TOTAL_DEBT_CAP / HILL_MAX_LAYERS;

export function hillLayers(debt: number): number {
  if (!Number.isFinite(debt) || debt <= 0) return 0;
  return Math.min(HILL_MAX_LAYERS, Math.ceil(debt / HILL_POINTS_PER_LAYER));
}

/** 左右晃的角度（度）：三層才開始，越高晃越大；0＝不晃。意思是「站不太穩」，不是領獎台 */
export function hillSway(layers: number): number {
  return layers < 3 ? 0 : 0.8 + (Math.min(layers, HILL_MAX_LAYERS) - 3) * 0.6;
}
