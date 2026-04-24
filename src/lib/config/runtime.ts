export function isSupabaseRealtimeDisabled(): boolean {
  return process.env.NEXT_PUBLIC_DISABLE_SUPABASE_REALTIME === '1'
}
