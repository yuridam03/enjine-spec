import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const migrationPath = path.join(
  process.cwd(),
  'supabase/migrations/20260408103000_limit_initial_chat_room_participants_to_representatives.sql'
)

describe('approve_application representative participant migration', () => {
  it('prefers one representative per company when seeding initial chat participants', () => {
    const sql = fs.readFileSync(migrationPath, 'utf8')

    expect(sql).toContain("CASE WHEN role = 'admin' THEN 0 ELSE 1 END")
    expect(sql).toContain('v_initial_participants := array_remove(')
    expect(sql).toContain('ARRAY[v_posting_primary_user, v_applicant_primary_user]')
    expect(sql).toContain('participant_user_ids)')
    expect(sql).toContain('v_initial_participants')
  })
})
