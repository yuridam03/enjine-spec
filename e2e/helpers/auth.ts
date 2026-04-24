import type { BrowserContext, Page } from '@playwright/test'
import {
  JWT_COOKIE_NAME,
  JWT_MAX_AGE,
  cookieOptions,
  signJWT,
  type JWTPayload
} from '../../src/lib/auth/jwt'
import {
  ADMIN_JWT_COOKIE_NAME,
  ADMIN_JWT_MAX_AGE,
  adminCookieOptions,
  signAdminJWT,
  type AdminJWTPayload
} from '../../src/lib/auth/admin-jwt'
import { loadE2EEnv } from '../env'

loadE2EEnv()

type UserSession = Omit<JWTPayload, 'iat' | 'exp'>
type AdminSession = Omit<AdminJWTPayload, 'iat' | 'exp'>
type SessionTarget = BrowserContext | Page
type UserSessionOverrides = Partial<Omit<UserSession, 'role'>> & {
  role?: string | null
}

const E2E_BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:3000'

export const seededUserSessions = {
  primaryCompanyAdmin: {
    user_id: 'usr_SEED000000000000000001',
    company_id: 'cmp_SEED000000000000000001',
    auth_provider: 'line',
    line_user_id: 'U_yamada_taro',
    role: 'admin',
    phone_verified: true,
    phone_verified_at: Date.parse('2026-03-12T00:00:00Z')
  } satisfies UserSession,
  secondCompanyAdmin: {
    user_id: 'usr_SEED000000000000000003',
    company_id: 'cmp_SEED000000000000000002',
    auth_provider: 'line',
    line_user_id: 'U_suzuki_ichiro',
    role: 'admin',
    phone_verified: true,
    phone_verified_at: Date.parse('2026-03-12T00:00:00Z')
  } satisfies UserSession,
  unverifiedUser: {
    user_id: 'usr_SEED000000000000000001',
    company_id: 'cmp_SEED000000000000000001',
    auth_provider: 'line',
    line_user_id: 'U_yamada_taro',
    role: 'admin',
    phone_verified: false,
    phone_verified_at: null
  } satisfies UserSession,
  noCompanyUser: {
    user_id: 'usr_SEED000000000000000001',
    company_id: null,
    auth_provider: 'line',
    line_user_id: 'U_yamada_taro',
    role: 'member',
    phone_verified: true,
    phone_verified_at: Date.now()
  } satisfies UserSession
} as const

export const seededAdminSession = {
  admin_id: 'adm_SEED000000000000000001',
  email: 'admin@enjine.local',
  display_name: '運営管理者',
  admin_role: 'super_admin'
} satisfies AdminSession

function getContext(target: SessionTarget): BrowserContext {
  if ('addCookies' in target) {
    return target
  }
  return target.context()
}

function toPlaywrightCookie(
  name: string,
  value: string,
  maxAge: number,
  options: {
    httpOnly: boolean
    secure: boolean
    sameSite: 'lax' | 'strict' | 'none'
    path: string
  }
): Parameters<BrowserContext['addCookies']>[0][number] {
  const sameSite =
    options.sameSite === 'strict' ? 'Strict' : options.sameSite === 'none' ? 'None' : 'Lax'

  return {
    name,
    value,
    url: E2E_BASE_URL,
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite,
    expires: Math.floor(Date.now() / 1000) + maxAge
  }
}

async function setUserSession(target: SessionTarget, session: UserSession): Promise<void> {
  const token = await signJWT(session)
  await getContext(target).addCookies([
    toPlaywrightCookie(JWT_COOKIE_NAME, token, JWT_MAX_AGE, cookieOptions)
  ])
}

function normalizeUserRole(role: string | null | undefined): UserSession['role'] {
  if (role === 'admin' || role === 'member') {
    return role
  }

  throw new Error(`Unsupported E2E user role: ${String(role)}`)
}

async function setAdminSession(target: SessionTarget, session: AdminSession): Promise<void> {
  const token = await signAdminJWT(session)
  await getContext(target).addCookies([
    toPlaywrightCookie(ADMIN_JWT_COOKIE_NAME, token, ADMIN_JWT_MAX_AGE, adminCookieOptions)
  ])
}

export async function loginAsUser(
  target: SessionTarget,
  overrides: UserSessionOverrides = {}
): Promise<void> {
  const session = {
    ...seededUserSessions.primaryCompanyAdmin,
    ...overrides
  }

  await setUserSession(target, {
    ...session,
    role: normalizeUserRole(session.role)
  })
}

export async function loginAsUnverifiedUser(
  target: SessionTarget,
  overrides: UserSessionOverrides = {}
): Promise<void> {
  const session = {
    ...seededUserSessions.unverifiedUser,
    ...overrides
  }

  await setUserSession(target, {
    ...session,
    role: normalizeUserRole(session.role)
  })
}

export async function loginAsNoCompanyUser(
  target: SessionTarget,
  overrides: UserSessionOverrides = {}
): Promise<void> {
  const session = {
    ...seededUserSessions.noCompanyUser,
    ...overrides
  }

  await setUserSession(target, {
    ...session,
    role: normalizeUserRole(session.role)
  })
}

export async function loginAsAdmin(
  target: SessionTarget,
  overrides: Partial<AdminSession> = {}
): Promise<void> {
  const session: AdminSession = {
    ...seededAdminSession,
    ...overrides,
    display_name: overrides.display_name ?? seededAdminSession.display_name
  }

  await setAdminSession(target, session)
}
