import type { Database } from '@/types/database'

type UpsertAuthProviderArgs =
  Database['public']['Functions']['upsert_auth_provider_user']['Args']

export interface AuthProviderUpsertPayload<TMetadata = Record<string, unknown>> {
  p_provider: UpsertAuthProviderArgs['p_provider']
  p_provider_user_id: UpsertAuthProviderArgs['p_provider_user_id']
  p_email: string | null
  p_email_verified: boolean
  p_display_name: string | null
  p_avatar_url: string | null
  p_metadata: TMetadata
}

export interface GoogleAuthProviderMetadata {
  email_verified: boolean
  name: string | null
  picture: string | null
}

export interface AppleAuthProviderMetadata {
  email_verified: boolean | string | null
  is_private_email: boolean | string | null
  relay_email: boolean
  name_source: 'user_param' | 'fallback'
}

export type AuthProviderRpcUserRow =
  Database['public']['Functions']['upsert_auth_provider_user']['Returns'][number]

export function getRpcUserRow<T>(data: T | T[] | null): T | null {
  if (Array.isArray(data)) {
    return data[0] ?? null
  }

  return data
}
