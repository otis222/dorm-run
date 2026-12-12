import { mealAssets, type MealAssetName } from '@/components/avatar/assetMap';
import type { PhotoSource } from '@/domain/types';

export { FoodPicker } from './FoodPicker';
export { MacroRings } from './MacroRings';
export { MealPyramid } from './MealPyramid';

/** 還在佇列裡（沒上傳）的照片：本機檔，或 Demo 樣本 sample:<id> */
export function localPhotoSource(uri: string | null | undefined): PhotoSource | null {
  if (!uri) return null;
  if (uri.startsWith('sample:')) {
    const key = `sample_${uri.slice(7)}`;
    return key in mealAssets ? mealAssets[key as MealAssetName] : null;
  }
  return { uri };
}
