import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type BrowserSupabaseGlobal = typeof globalThis & {
  __enjineSupabaseBrowserClient__?: SupabaseClient<Database>
}

const BROWSER_CLIENT_KEY = '__enjineSupabaseBrowserClient__'

export function createClient(): SupabaseClient<Database> {
  const globalScope = globalThis as BrowserSupabaseGlobal

  if (!globalScope[BROWSER_CLIENT_KEY]) {
    globalScope[BROWSER_CLIENT_KEY] = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  }

  return globalScope[BROWSER_CLIENT_KEY]
}
