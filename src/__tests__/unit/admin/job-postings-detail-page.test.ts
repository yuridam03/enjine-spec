import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const srcRoot = resolve(__dirname, '../../../')

function readComponent(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf-8')
}

describe('Admin job-posting detail rejection display', () => {
  it('keeps the job title in the page heading and basic info section', () => {
    const src = readComponent('app/admin/job-postings/[id]/page.tsx')

    expect(src).toContain('<h1 className="break-words font-serif text-2xl font-bold text-stone-900">{jobPosting.title}</h1>')
    expect(src).toContain('<InfoRow label="求人タイトル" value={jobPosting.title} />')
  })

  it('keeps the rejection panel visible for rejected items and wraps long comments', () => {
    const src = readComponent('app/admin/job-postings/[id]/page.tsx')

    expect(src).toContain("jobPosting.status === 'rejected'")
    expect(src).toContain('差し戻し理由は登録されていません。')
    expect(src).toContain('whitespace-pre-wrap break-words')
  })

  it('shows business category fallback text for companies without category codes', () => {
    const src = readComponent('app/admin/job-postings/[id]/page.tsx')

    expect(src).toContain('groupBusinessCategoryLabels(')
    expect(src).toContain('label="対応業種"')
    expect(src).toContain(": '未登録'")
  })

  it('renders admin-only featured toggle and recommended point inputs', () => {
    const src = readComponent('app/admin/job-postings/[id]/page.tsx')

    expect(src).toContain('注目求人として扱う')
    expect(src).toContain('おすすめポイント')
    expect(src).toContain('最大3件・各80文字')
    expect(src).toContain('おすすめ設定を保存')
  })
})
