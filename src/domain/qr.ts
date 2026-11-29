/**
 * 加好友 QR Code（S22）：產生與解析 `dormrun://friend/<handle>`。
 * 純函式，不可 import React Native。
 */
import { isValidHandle } from './onboarding';

const FRIEND_QR_PREFIX = 'dormrun://friend/';

/** 產生我的好友 QR 內容：`dormrun://friend/<handle>`（小寫） */
export function friendQrValue(handle: string): string {
  return `${FRIEND_QR_PREFIX}${handle.trim().toLowerCase()}`;
}

/**
 * 解析好友 QR 內容：只接受 `dormrun://friend/<handle>`（scheme／host 不分大小寫、忽略頭尾空白），
 * handle 轉小寫並須符合 `^[a-z0-9_]{3,20}$`（與 onboarding.isValidHandle 一致）；其餘回傳 null。
 */
export function parseFriendQr(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.toLowerCase().startsWith(FRIEND_QR_PREFIX)) return null;
  const handle = trimmed.slice(FRIEND_QR_PREFIX.length).toLowerCase();
  return isValidHandle(handle) ? handle : null;
}
