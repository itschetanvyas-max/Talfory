import type { DataProvider } from './provider';

/**
 * Chooses the back end. If both Supabase settings are present in .env the app
 * talks to Supabase; otherwise it runs in Demo mode on synthetic data.
 * Each provider is loaded on demand, so the Supabase client library is never
 * downloaded in Demo mode (and the demo code is never downloaded in production).
 */
export async function createProvider(env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string } = import.meta.env): Promise<DataProvider> {
  const url = env.VITE_SUPABASE_URL?.trim();
  const key = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (url && key) return (await import('./supabaseProvider')).createSupabaseProvider(url, key);
  return (await import('./demoProvider')).createDemoProvider();
}
