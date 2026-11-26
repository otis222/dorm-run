import { t } from '@/i18n/zh-TW';

/** 把 Supabase／網路錯誤轉成友善的中文訊息（不閃退、不顯示英文錯誤碼） */
export function authErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const msg = raw.toLowerCase();
  if (msg.includes('already registered') || msg.includes('already been registered')) {
    return t.auth.errors.emailTaken;
  }
  if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
    return t.auth.errors.wrongCredentials;
  }
  if (msg.includes('email not confirmed') || msg.includes('email 確認')) {
    return t.auth.errors.needsConfirm;
  }
  if (msg.includes('password') && msg.includes('6')) return t.auth.errors.passwordShort;
  if (msg.includes('network') || msg.includes('failed to fetch') || msg.includes('fetch failed')) {
    return t.auth.errors.network;
  }
  return t.common.genericError;
}
