#!/usr/bin/env node
/**
 * 全ページスクリーンショット撮影スクリプト
 * JWT認証cookieを直接生成して認証済み状態でスクショを撮る
 */
import { SignJWT } from 'jose'
import { chromium } from 'playwright'
import { mkdirSync } from 'fs'
import { join } from 'path'

const BASE_URL = 'http://localhost:3000'
const OUTPUT_DIR = 'docs/screenshots/2026-03-16_all-pages'

// Secrets from .env.local
const JWT_SECRET = new TextEncoder().encode('super-secret-jwt-token-with-at-least-32-characters-long')
const ADMIN_JWT_SECRET = new TextEncoder().encode('admin-dev-secret-change-in-production-enjine-2026')

// Seed user: 山田太郎 (admin of 山田建設)
const userPayload = {
  user_id: 'usr_SEED000000000000000001',
  company_id: 'cmp_SEED000000000000000001',
  line_user_id: 'U_yamada_taro',
  role: 'admin',
  phone_verified: true,
  phone_verified_at: null,
}

// Admin user
const adminPayload = {
  admin_id: 'adm_SEED000000000000000001',
  email: 'admin@enjine.local',
  admin_role: 'super_admin',
}

async function generateTokens() {
  const userToken = await new SignJWT({ ...userPayload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(JWT_SECRET)

  const adminToken = await new SignJWT({ ...adminPayload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(ADMIN_JWT_SECRET)

  return { userToken, adminToken }
}

// Public pages (no auth needed)
const publicPages = [
  { path: '/', name: 'top' },
  { path: '/auth/login', name: 'auth-login' },
  { path: '/auth/register', name: 'auth-register' },
  { path: '/auth/reverify', name: 'auth-reverify' },
  { path: '/companies', name: 'public-companies' },
  { path: '/projects/search', name: 'projects-search' },
]

// User-authenticated pages
const userPages = [
  { path: '/company', name: 'company' },
  { path: '/company/edit', name: 'company-edit' },
  { path: '/company/members', name: 'company-members' },
  { path: '/company/referrals', name: 'company-referrals' },
  { path: '/profile', name: 'profile' },
  { path: '/profile/availability', name: 'profile-availability' },
  { path: '/projects', name: 'projects' },
  { path: '/projects/new', name: 'projects-new' },
  { path: `/projects/prj_SEED000000000000000001`, name: 'projects-detail' },
  { path: `/projects/prj_SEED000000000000000001/applications`, name: 'projects-applications' },
  { path: '/job-postings', name: 'job-postings' },
  { path: '/job-postings/new', name: 'job-postings-new' },
  { path: '/messages', name: 'messages' },
  { path: '/notifications', name: 'notifications' },
  { path: '/settings/notifications', name: 'settings-notifications' },
  { path: '/search', name: 'search' },
  { path: '/antisocial-check/success', name: 'antisocial-check-success' },
  { path: '/antisocial-check/cancel', name: 'antisocial-check-cancel' },
]

// Admin pages
const adminPages = [
  { path: '/admin', name: 'admin-dashboard' },
  { path: '/admin/companies', name: 'admin-companies' },
  { path: '/admin/projects', name: 'admin-projects' },
  { path: '/admin/job-postings', name: 'admin-job-postings' },
  { path: '/admin/antisocial-checks', name: 'admin-antisocial-checks' },
  { path: '/admin/login', name: 'admin-login' },
]

async function main() {
  mkdirSync(OUTPUT_DIR, { recursive: true })

  const { userToken, adminToken } = await generateTokens()
  const browser = await chromium.launch()

  // 1. Public pages
  console.log('--- Public pages ---')
  const publicCtx = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  for (const page of publicPages) {
    const p = await publicCtx.newPage()
    try {
      await p.goto(`${BASE_URL}${page.path}`, { waitUntil: 'networkidle', timeout: 15000 })
      await p.screenshot({ path: join(OUTPUT_DIR, `${page.name}.png`), fullPage: true })
      console.log(`  OK: ${page.name}`)
    } catch (e) {
      console.log(`  FAIL: ${page.name} — ${e.message}`)
    }
    await p.close()
  }
  await publicCtx.close()

  // 2. User-authenticated pages
  console.log('--- User pages (山田太郎) ---')
  const userCtx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  })
  await userCtx.addCookies([{
    name: 'enjine_session',
    value: userToken,
    domain: 'localhost',
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'Lax',
  }])
  for (const page of userPages) {
    const p = await userCtx.newPage()
    try {
      await p.goto(`${BASE_URL}${page.path}`, { waitUntil: 'networkidle', timeout: 15000 })
      await p.screenshot({ path: join(OUTPUT_DIR, `${page.name}.png`), fullPage: true })
      console.log(`  OK: ${page.name}`)
    } catch (e) {
      console.log(`  FAIL: ${page.name} — ${e.message}`)
    }
    await p.close()
  }
  await userCtx.close()

  // 3. Admin pages
  console.log('--- Admin pages ---')
  const adminCtx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
  })
  await adminCtx.addCookies([{
    name: 'enjine_admin_session',
    value: adminToken,
    domain: 'localhost',
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'Lax',
  }])
  for (const page of adminPages) {
    const p = await adminCtx.newPage()
    try {
      await p.goto(`${BASE_URL}${page.path}`, { waitUntil: 'networkidle', timeout: 15000 })
      await p.screenshot({ path: join(OUTPUT_DIR, `${page.name}.png`), fullPage: true })
      console.log(`  OK: ${page.name}`)
    } catch (e) {
      console.log(`  FAIL: ${page.name} — ${e.message}`)
    }
    await p.close()
  }
  await adminCtx.close()

  await browser.close()
  console.log(`\nDone. Screenshots saved to ${OUTPUT_DIR}/`)
}

main().catch(console.error)
