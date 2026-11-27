/**
 * 餐點照片：壓縮（長邊 1024 px、JPEG 0.7；docs/02 §11）＋存進 App 文件資料夾（離線佇列用：
 * 系統可能清掉快取資料夾，文件資料夾不會）。上傳成功、分析完才刪掉本機副本。
 */
import { Platform } from 'react-native';

const LONG_EDGE = 1024;
const JPEG_QUALITY = 0.7;
const QUEUE_DIR = 'meal-queue';

export async function compressPhoto(uri: string): Promise<string> {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const image = await ImageManipulator.manipulate(uri, {
    maxWidth: LONG_EDGE,
    maxHeight: LONG_EDGE,
  }).renderAsync();
  const out = await image.saveAsync({ compress: JPEG_QUALITY, format: SaveFormat.JPEG });
  return out.uri;
}

/** 複製到文件資料夾的 meal-queue/{id}.jpg；網頁預覽（Demo）沒有檔案系統 → 原樣回傳 */
export async function persistPhoto(uri: string, id: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  const { Directory, File, Paths } = await import('expo-file-system');
  const dir = new Directory(Paths.document, QUEUE_DIR);
  dir.create({ idempotent: true, intermediates: true });
  const dest = new File(dir, `${id}.jpg`);
  if (dest.exists) dest.delete();
  await new File(uri).copy(dest);
  return dest.uri;
}

/** 刪掉本機副本（找不到就算了） */
export async function removePhoto(uri: string): Promise<void> {
  if (Platform.OS === 'web' || !uri.startsWith('file:')) return;
  try {
    const { File } = await import('expo-file-system');
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // 檔案已經不在：不影響流程
  }
}
