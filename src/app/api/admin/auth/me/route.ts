import { NextResponse } from 'next/server'
import { getCurrentAdmin } from '@/lib/auth/admin-session'

export async function GET() {
  const admin = await getCurrentAdmin()

  if (!admin) {
    return NextResponse.json({ error: '認証が必要です' }, { status: 401 })
  }

  return NextResponse.json({
    admin: {
      admin_id: admin.admin_id,
      email: admin.email,
      display_name: admin.display_name,
      admin_role: admin.admin_role,
    },
  })
}
