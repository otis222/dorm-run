import { router, type Href } from 'expo-router';

/** 能返回就返回；沒有上一頁（例：重開 App、通知點進來）就換到 fallback（預設主頁） */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
