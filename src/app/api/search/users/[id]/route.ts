import { NextRequest, NextResponse } from 'next/server'
import { apiRateLimit } from '@/lib/auth/rate-limit'
import { getCurrentUser } from '@/lib/auth/session'
import { fetchUserDetail } from '@/lib/search/helpers'
import { isValidPrefixedId } from '@/lib/id'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const rateLimitResponse = apiRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }


  // 1. 認証
  const user = await getCurrentUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!user.phone_verified) {
    return NextResponse.json(
      { error: 'Phone verification required' },
      { status: 403 }
    )
  }

  // 2. ID バリデーション
  const { id } = await params
  if (!isValidPrefixedId(id, 'usr')) {
    return NextResponse.json({ error: 'Invalid user ID format' }, { status: 400 })
  }

  // 3. ユーザー詳細取得（共有ロジック）
  const result = await fetchUserDetail(id)
  if (!result) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }

  return NextResponse.json(result)
}
