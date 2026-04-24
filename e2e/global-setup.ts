import { cleanupRegisteredTestData, resetTestDataRegistry } from './helpers/db'
import { getSupabaseRestUrl, loadE2EEnv } from './env'

export default async function globalSetup(): Promise<void> {
  const env = loadE2EEnv()

  try {
    const response = await fetch(getSupabaseRestUrl(), {
      method: 'GET',
      headers: env.supabaseAnonKey
        ? {
            apikey: env.supabaseAnonKey,
            Authorization: `Bearer ${env.supabaseAnonKey}`
          }
        : undefined,
      signal: AbortSignal.timeout(3_000)
    })

    if (response.status >= 500) {
      throw new Error(`Supabase healthcheck returned ${response.status}`)
    }
  } catch {
    throw new Error("Supabase is not running. Run 'npx supabase start' first.")
  }

  await cleanupRegisteredTestData()
  resetTestDataRegistry()
}
