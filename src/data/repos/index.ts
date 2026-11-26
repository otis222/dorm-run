import { env } from '@/lib/env';
import { getSupabase } from '@/lib/supabase';

import { createDemoRepos } from './demo';
import { createSupabaseRepos } from './supabase';
import type { Repos } from './types';

/** 依 EXPO_PUBLIC_DEMO_MODE 選實作：1＝全離線 Demo；其他＝連 Supabase */
export const repos: Repos = env.demoMode ? createDemoRepos() : createSupabaseRepos(getSupabase);

export type { Repos } from './types';
