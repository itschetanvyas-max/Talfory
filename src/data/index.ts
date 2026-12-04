import type { DataProvider } from './provider';
import { createDemoProvider } from './demoProvider';
import { createSupabaseProvider } from './supabaseProvider';

/**
 * Chooses the back end. If both Supabase settings are present in .env the app
 * talks to Supabase; otherwise it runs in Demo mode on synthetic data.
 */
export function createProvider(env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } = import.meta.env): DataProvider {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && key) return createSupabaseProvider(url, key);
  return createDemoProvider();
}
