import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JWTPayload } from '@/lib/auth/jwt'

// --- Types ---

export interface MemberRow {
  id: string
  display_name: string
  avatar_url: string | null
  role: string
  job_category: string | null
  created_at: string
}

export interface MemberResponse {
  id: string
  displayName: string
  avatarUrl: string | null
  role: 'admin' | 'member'
  jobCategory: string | null
  createdAt: string
}

// --- Helpers ---

export function memberRowToResponse(row: MemberRow): MemberResponse {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    role: row.role as 'admin' | 'member',
    jobCategory: row.job_category,
    createdAt: row.created_at,
  }
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase()
}

// --- DB-based admin verification ---

export async function requireCompanyAdminFromDb(
  jwtUser: JWTPayload,
  companyId: string,
): Promise<{ userId: string; companyId: string; role: 'admin' }> {
  const supabase = createAdminClient()
  const { data: dbUser } = await supabase
    .from('users')
    .select('id, company_id, role')
    .eq('id', jwtUser.user_id)
    .single()

  if (!dbUser || dbUser.company_id !== companyId || dbUser.role !== 'admin') {
    throw new ForbiddenError('Admin role required')
  }
  return { userId: dbUser.id, companyId: dbUser.company_id, role: 'admin' as const }
}

export class ForbiddenError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ForbiddenError'
  }
}

// --- RPC error mapping ---

export function mapRpcErrorToResponse(error: { message: string }): NextResponse {
  const msg = error.message
  if (msg.includes('INVALID_INVITE_CODE')) return NextResponse.json({ error: 'INVALID_INVITE_CODE' }, { status: 404 })
  if (msg.includes('USER_ALREADY_IN_COMPANY')) return NextResponse.json({ error: 'Already belongs to a company' }, { status: 409 })
  if (msg.includes('CANNOT_CHANGE_OWN_ROLE')) return NextResponse.json({ error: 'Cannot change own role' }, { status: 400 })
  if (msg.includes('INVALID_ROLE')) return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
  if (msg.includes('MEMBER_NOT_FOUND')) return NextResponse.json({ error: 'Member not found' }, { status: 404 })
  if (msg.includes('LAST_ADMIN')) return NextResponse.json({ error: 'At least one admin required' }, { status: 400 })
  if (msg.includes('CANNOT_REMOVE_SELF')) return NextResponse.json({ error: 'Cannot remove yourself' }, { status: 400 })
  if (msg.includes('REQUESTING_USER_NOT_ADMIN')) return NextResponse.json({ error: 'Admin role required' }, { status: 403 })
  console.error('RPC error:', msg)
  return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
}
