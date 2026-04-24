import { expect } from '@playwright/test'
import { test } from '../fixtures'
import {
  loginAsDatabaseUser,
  postJsonInPage
} from '../helpers/application-matching'

const PROVISIONAL_USER_ID = 'usr_SEED000000000000000005'
const SEEDED_PUBLISHED_PROJECT_ID = 'prj_SEED000000000000000001'

test.describe('provisional company restrictions', () => {
  test('provisional company user cannot create a project', async ({ page, db }) => {
    const provisionalUser = await db.getUserById(PROVISIONAL_USER_ID)
    if (!provisionalUser) {
      throw new Error(`Seed user not found: ${PROVISIONAL_USER_ID}`)
    }

    await loginAsDatabaseUser(page, provisionalUser)

    const response = await postJsonInPage<{ error: string }>(page, '/api/projects', {
      title: `E2E 仮登録案件 ${Date.now()}`,
      status: 'draft'
    })

    expect(response.status).toBe(403)
    expect(response.data?.error).toBe('本登録企業のみ案件を投稿できます')
  })

  test('provisional company user cannot create a job posting', async ({ page, db }) => {
    const provisionalUser = await db.getUserById(PROVISIONAL_USER_ID)
    if (!provisionalUser) {
      throw new Error(`Seed user not found: ${PROVISIONAL_USER_ID}`)
    }

    await loginAsDatabaseUser(page, provisionalUser)

    const response = await postJsonInPage<{ error: string }>(page, '/api/job-postings', {
      title: `E2E 仮登録求人 ${Date.now()}`,
      status: 'draft'
    })

    expect(response.status).toBe(403)
    expect(response.data?.error).toBe('本登録企業のみ求人を作成できます')
  })

  test('provisional company user cannot apply to a published project', async ({ page, db }) => {
    const provisionalUser = await db.getUserById(PROVISIONAL_USER_ID)
    if (!provisionalUser) {
      throw new Error(`Seed user not found: ${PROVISIONAL_USER_ID}`)
    }

    await loginAsDatabaseUser(page, provisionalUser)

    const response = await postJsonInPage<{ error: string }>(page, '/api/applications', {
      projectId: SEEDED_PUBLISHED_PROJECT_ID,
      assignedUserIds: [PROVISIONAL_USER_ID]
    })

    expect(response.status).toBe(403)
    expect(response.data?.error).toBe('Active company registration required')
  })
})
