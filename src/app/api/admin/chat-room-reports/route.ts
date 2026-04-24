import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentAdmin } from '@/lib/auth/admin-session'
import { createAdminClient } from '@/lib/supabase/admin'

const statusQuerySchema = z
  .enum(['all', 'unreviewed', 'in_progress', 'completed'])
  .optional()
  .default('all')

export async function GET(request: NextRequest) {
  const admin = await getCurrentAdmin()
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const statusParam = statusQuerySchema.safeParse(searchParams.get('status') ?? undefined)
  const adminStatus = statusParam.success ? statusParam.data : 'all'

  const supabase = createAdminClient()

  let query = supabase
    .from('chat_room_reports')
    .select(
      'id, chat_room_id, reporter_company_id, reported_company_id, category, detail, admin_status, created_at'
    )
    .order('created_at', { ascending: false })

  if (adminStatus !== 'all') {
    query = query.eq('admin_status', adminStatus)
  }

  const { data: reports, error } = await query

  if (error) {
    console.error('admin chat_room_reports list failed:', error)
    return NextResponse.json({ error: 'Failed to fetch reports' }, { status: 500 })
  }

  const rows = reports ?? []
  const roomIds = [...new Set(rows.map((r) => r.chat_room_id))]
  const companyIds = new Set<string>()
  for (const r of rows) {
    companyIds.add(r.reporter_company_id)
    companyIds.add(r.reported_company_id)
  }

  const [roomsRes, companiesRes] = await Promise.all([
    roomIds.length === 0
      ? Promise.resolve({ data: [] as { id: string; project_id: string }[] })
      : supabase.from('chat_rooms').select('id, project_id').in('id', roomIds),
    companyIds.size === 0
      ? Promise.resolve({ data: [] as { id: string; name: string }[] })
      : supabase.from('companies').select('id, name').in('id', [...companyIds]),
  ])

  const projectIds = [...new Set((roomsRes.data ?? []).map((x) => x.project_id))]
  const { data: projects } =
    projectIds.length === 0
      ? { data: [] as { id: string; title: string }[] }
      : await supabase.from('projects').select('id, title').in('id', projectIds)

  const roomToProject = new Map((roomsRes.data ?? []).map((r) => [r.id, r.project_id]))
  const projectTitle = new Map((projects ?? []).map((p) => [p.id, p.title]))
  const companyName = new Map((companiesRes.data ?? []).map((c) => [c.id, c.name]))

  const result = rows.map((r) => {
    const pid = roomToProject.get(r.chat_room_id)
    return {
      id: r.id,
      chatRoomId: r.chat_room_id,
      projectTitle: pid ? (projectTitle.get(pid) ?? '（不明）') : '（不明）',
      reporterCompanyId: r.reporter_company_id,
      reporterCompanyName: companyName.get(r.reporter_company_id) ?? '（不明）',
      reportedCompanyId: r.reported_company_id,
      reportedCompanyName: companyName.get(r.reported_company_id) ?? '（不明）',
      category: r.category,
      detail: r.detail,
      adminStatus: r.admin_status,
      createdAt: r.created_at,
    }
  })

  return NextResponse.json({ reports: result })
}
