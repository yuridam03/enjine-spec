import { NextResponse } from 'next/server'
import bcryptjs from 'bcryptjs'
import { createAdminClient } from '@/lib/supabase/admin'
import { signAdminJWT, ADMIN_JWT_COOKIE_NAME, adminCookieOptions } from '@/lib/auth/admin-jwt'
import { checkRateLimit, getClientIp } from '@/lib/auth/rate-limit'

export async function POST(request: Request) {
  const ip = getClientIp({
    method: request.method,
    headers: request.headers,
    nextUrl: { pathname: '/api/admin/auth/login' },
  })

  if (!checkRateLimit(ip, 5, 60000)) {
    return NextResponse.json(
      { error: 'リクエストが多すぎます。しばらく経ってからお試しください' },
      { status: 429 },
    )
  }

  let email: string
  let password: string

  try {
    const body = await request.json()
    email = body.email
    password = body.password
  } catch {
    return NextResponse.json({ error: '不正なリクエストです' }, { status: 400 })
  }

  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return NextResponse.json({ error: 'メールアドレスとパスワードは必須です' }, { status: 400 })
  }

  const normalizedEmail = email.toLowerCase()
  const admin = createAdminClient()

  const { data: adminUser, error } = await admin
    .from('admin_users')
    .select('id, email, password_hash, display_name, role, is_active')
    .eq('email', normalizedEmail)
    .single()

  if (error || !adminUser) {
    return NextResponse.json({ error: '認証情報が正しくありません' }, { status: 401 })
  }

  if (!adminUser.is_active) {
    return NextResponse.json({ error: '認証情報が正しくありません' }, { status: 401 })
  }

  const passwordValid = await bcryptjs.compare(password, adminUser.password_hash)
  if (!passwordValid) {
    return NextResponse.json({ error: '認証情報が正しくありません' }, { status: 401 })
  }

  const token = await signAdminJWT({
    admin_id: adminUser.id,
    email: adminUser.email,
    display_name: adminUser.display_name,
    admin_role: adminUser.role as 'super_admin' | 'operator',
  })

  // Update last_login_at
  await admin
    .from('admin_users')
    .update({ last_login_at: new Date().toISOString() })
    .eq('id', adminUser.id)

  const response = NextResponse.json({
    admin: {
      id: adminUser.id,
      email: adminUser.email,
      display_name: adminUser.display_name,
      role: adminUser.role,
    },
  })

  response.cookies.set(ADMIN_JWT_COOKIE_NAME, token, adminCookieOptions)
  return response
}
