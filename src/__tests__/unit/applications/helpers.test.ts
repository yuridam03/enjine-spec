/**
 * @vitest-environment node
 */
import { describe, it, expect } from 'vitest'
import {
  applicationRowToResponse,
  applicationListItemToResponse,
  applicationDetailToResponse,
  APPLICATION_STATUS_LABELS,
} from '@/lib/applications/helpers'

describe('applicationRowToResponse', () => {
  it('converts snake_case to camelCase', () => {
    const row = {
      id: 'apl_TEST000000000000000001',
      project_id: 'prj_TEST000000000000000001',
      applicant_company_id: 'cmp_TEST000000000000000001',
      assigned_user_ids: ['usr_TEST000000000000000001'],
      status: 'pending',
      created_at: '2026-03-13T00:00:00Z',
      updated_at: '2026-03-13T00:00:00Z',
    }
    const result = applicationRowToResponse(row)
    expect(result).toEqual({
      id: 'apl_TEST000000000000000001',
      projectId: 'prj_TEST000000000000000001',
      applicantCompanyId: 'cmp_TEST000000000000000001',
      assignedUserIds: ['usr_TEST000000000000000001'],
      status: 'pending',
      message: null,
      createdAt: '2026-03-13T00:00:00Z',
      updatedAt: '2026-03-13T00:00:00Z',
    })
  })

  it('defaults assigned_user_ids to empty array when null', () => {
    const row = {
      id: 'apl_TEST000000000000000001',
      project_id: 'prj_TEST000000000000000001',
      applicant_company_id: 'cmp_TEST000000000000000001',
      assigned_user_ids: null,
      status: 'pending',
      created_at: '2026-03-13T00:00:00Z',
      updated_at: '2026-03-13T00:00:00Z',
    }
    const result = applicationRowToResponse(row)
    expect(result.assignedUserIds).toEqual([])
  })
})

describe('applicationListItemToResponse', () => {
  const baseRow = {
    id: 'apl_TEST000000000000000001',
    project_id: 'prj_TEST000000000000000001',
    applicant_company_id: 'cmp_TEST000000000000000001',
    assigned_user_ids: ['usr_TEST000000000000000001'],
    status: 'pending',
    message: null,
    created_at: '2026-03-13T00:00:00Z',
    updated_at: '2026-03-13T00:00:00Z',
  }

  const company = {
    id: 'cmp_TEST000000000000000001',
    name: 'テスト建設',
    address: '東京都渋谷区',
    specialties: '建築',
    strengths: '丁寧な施工',
    business_category_large_codes: [] as string[],
    business_category_small_codes: [] as string[],
    receiving_interest: 'actively_looking',
    logo_url: null,
    average_rating: 4.5,
    identity_verification_status: 'verified',
    anti_social_check_status: 'verified',
    referral_badge: null,
    website_url: null,
    capital_amount: null,
    instagram_url: null,
    facebook_url: null,
  }

  const users = [
    {
      id: 'usr_TEST000000000000000001',
      display_name: '田中太郎',
      job_category: '大工',
      qualifications: ['1級建築士'],
      avatar_url: null,
    },
  ]

  it('converts to list item response with company and users', () => {
    const result = applicationListItemToResponse(baseRow, company, users)
    expect(result.id).toBe('apl_TEST000000000000000001')
    expect(result.applicantCompany.name).toBe('テスト建設')
    expect(result.applicantCompany.averageRating).toBe(4.5)
    expect(result.assignedUsers).toHaveLength(1)
    expect(result.assignedUsers[0].displayName).toBe('田中太郎')
    expect(result.assignedUsers[0].qualifications).toEqual(['1級建築士'])
  })

  it('handles null company fields', () => {
    const nullCompany = {
      ...company,
      specialties: null,
      strengths: null,
      logo_url: null,
      referral_badge: null,
      website_url: null,
      capital_amount: null,
      instagram_url: null,
      facebook_url: null,
    }
    const result = applicationListItemToResponse(baseRow, nullCompany, users)
    expect(result.applicantCompany.specialties).toBeNull()
    expect(result.applicantCompany.strengths).toBeNull()
    expect(result.applicantCompany.logoUrl).toBeNull()
    expect(result.applicantCompany.referralBadge).toBeNull()
  })

  it('handles empty users array', () => {
    const result = applicationListItemToResponse(baseRow, company, [])
    expect(result.assignedUsers).toEqual([])
  })

  it('handles null qualifications in user', () => {
    const usersWithNullQuals = [
      { ...users[0], qualifications: null },
    ]
    const result = applicationListItemToResponse(baseRow, company, usersWithNullQuals)
    expect(result.assignedUsers[0].qualifications).toEqual([])
  })
})

describe('applicationDetailToResponse', () => {
  const baseRow = {
    id: 'apl_TEST000000000000000001',
    project_id: 'prj_TEST000000000000000001',
    applicant_company_id: 'cmp_TEST000000000000000002',
    assigned_user_ids: ['usr_TEST000000000000000001'],
    status: 'approved',
    created_at: '2026-03-13T00:00:00Z',
    updated_at: '2026-03-13T00:00:00Z',
  }

  const project = {
    id: 'prj_TEST000000000000000001',
    title: 'テスト案件',
    description: '作業内容',
    location: '東京都',
    start_date: '2026-04-01',
    end_date: '2026-06-30',
    compensation: '日当25000円',
    status: 'published',
  }

  const applicantCompany = {
    id: 'cmp_TEST000000000000000002',
    name: '応募企業',
    address: '大阪府',
    contact_info: '06-1234-5678',
    contact_phone: '06-1234-5678',
    contact_email: 'apply@example.com',
    contact_person: '応募担当',
    contact_notes: '午後連絡希望',
    specialties: '内装',
    strengths: '丁寧',
    receiving_interest: 'open_to_offers',
    logo_url: null,
    photo_urls: [],
    average_rating: 3.5,
    identity_verification_status: 'verified',
    anti_social_check_status: 'pending',
    referral_badge: 'gold',
  }

  const postingCompany = {
    id: 'cmp_TEST000000000000000001',
    name: '投稿企業',
    contact_info: '03-9876-5432',
    contact_phone: '03-9876-5432',
    contact_email: 'post@example.com',
    contact_person: '投稿担当',
    contact_notes: '午前連絡希望',
  }

  const usersWithRecords = [
    {
      id: 'usr_TEST000000000000000001',
      display_name: '田中太郎',
      job_category: '大工',
      qualifications: ['1級建築士'],
      avatar_url: null,
      company_id: 'cmp_TEST000000000000000002',
      construction_records: [
        {
          id: 'crec_TEST00000000000000001',
          content: '木造住宅の建築',
          count: 50,
          years_of_experience: 10,
        },
      ],
    },
  ]

  it('includes contact info when status is approved', () => {
    const result = applicationDetailToResponse(
      baseRow,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      'chrm_TEST00000000000000001'
    )
    expect(result.applicantCompany.contactInfo).toBe('06-1234-5678')
    expect(result.postingCompany.contactInfo).toBe('03-9876-5432')
    expect(result.applicantCompany.contactPhone).toBe('06-1234-5678')
    expect(result.applicantCompany.contactEmail).toBe('apply@example.com')
    expect(result.applicantCompany.contactPerson).toBe('応募担当')
    expect(result.postingCompany.contactPerson).toBe('投稿担当')
    expect(result.chatRoomId).toBe('chrm_TEST00000000000000001')
  })

  it('hides contact info when status is pending', () => {
    const pendingRow = { ...baseRow, status: 'pending' }
    const result = applicationDetailToResponse(
      pendingRow,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      null
    )
    expect(result.applicantCompany.contactInfo).toBeNull()
    expect(result.postingCompany.contactInfo).toBeNull()
    expect(result.chatRoomId).toBeNull()
  })

  it('hides contact info when status is rejected', () => {
    const rejectedRow = { ...baseRow, status: 'rejected' }
    const result = applicationDetailToResponse(
      rejectedRow,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      null
    )
    expect(result.applicantCompany.contactInfo).toBeNull()
    expect(result.postingCompany.contactInfo).toBeNull()
  })

  it('includes construction records for assigned users', () => {
    const result = applicationDetailToResponse(
      baseRow,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      'chrm_TEST00000000000000001'
    )
    expect(result.assignedUsers[0].constructionRecords).toHaveLength(1)
    expect(result.assignedUsers[0].constructionRecords[0].content).toBe('木造住宅の建築')
    expect(result.assignedUsers[0].constructionRecords[0].yearsOfExperience).toBe(10)
  })

  it('filters out users not belonging to applicant company', () => {
    const mixedUsers = [
      ...usersWithRecords,
      {
        id: 'usr_TEST000000000000000099',
        display_name: '不正ユーザー',
        job_category: null,
        qualifications: [],
        avatar_url: null,
        company_id: 'cmp_TEST000000000000000099',
        construction_records: [],
      },
    ]
    const result = applicationDetailToResponse(
      baseRow,
      project,
      applicantCompany,
      postingCompany,
      mixedUsers,
      'chrm_TEST00000000000000001'
    )
    expect(result.assignedUsers).toHaveLength(1)
    expect(result.assignedUsers[0].id).toBe('usr_TEST000000000000000001')
  })

  it('includes project info', () => {
    const result = applicationDetailToResponse(
      baseRow,
      project,
      applicantCompany,
      postingCompany,
      usersWithRecords,
      null
    )
    expect(result.project.title).toBe('テスト案件')
    expect(result.project.location).toBe('東京都')
    expect(result.project.compensation).toBe('日当25000円')
  })
})

describe('APPLICATION_STATUS_LABELS', () => {
  it('has labels for all statuses', () => {
    expect(APPLICATION_STATUS_LABELS.pending).toBe('審査待ち')
    expect(APPLICATION_STATUS_LABELS.approved).toBe('承認済み')
    expect(APPLICATION_STATUS_LABELS.rejected).toBe('見送り')
  })
})
