import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { env, isSupabaseConfigured } from './env';

let client: SupabaseClient | null = null;

/**
 * 取得 Supabase client（延遲建立：Demo 模式下沒有 .env 也不會壞）。
 * 只有 src/data/repos/supabase/ 可以呼叫；畫面一律經過 repos。
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase 尚未設定：請在 .env 填 EXPO_PUBLIC_SUPABASE_URL／EXPO_PUBLIC_SUPABASE_ANON_KEY，或設 EXPO_PUBLIC_DEMO_MODE=1。',
    );
  }
  client = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // App 在前景時才自動刷新 token（Supabase 對 React Native 的建議做法）
  if (Platform.OS !== 'web') {
    const c = client;
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void c.auth.startAutoRefresh();
      else void c.auth.stopAutoRefresh();
    });
  }
  return client;
}
