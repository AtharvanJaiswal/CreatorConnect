import { createBrowserClient } from '@supabase/ssr';
import { validateSupabaseConfig, type SupabaseConfig } from './env';

export { validateSupabaseConfig, type SupabaseConfig };

export function createClient() {
  const { supabaseUrl, supabaseAnonKey } = validateSupabaseConfig();
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
