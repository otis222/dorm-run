/**
 * App 端環境變數（只允許公開值）。
 * 注意：Expo 只會內嵌「直接寫出 process.env.EXPO_PUBLIC_XXX」的存取方式，不能用動態 key。
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  demoMode: process.env.EXPO_PUBLIC_DEMO_MODE === '1',
} as const;

export const isSupabaseConfigured = env.supabaseUrl !== '' && env.supabaseAnonKey !== '';
