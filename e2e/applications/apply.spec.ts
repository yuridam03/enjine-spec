import { expect } from '@playwright/test'
import { test } from '../fixtures'
import {
  countNotifications,
  createApplicationFixture,
  loginAsDatabaseUser,
  postJsonInPage
} from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

test.describe('application flow', () => {
  test('company B applies to company A project and the owner sees the application with a notification', async ({
    authenticatedPage,
    secondCompanyPage,
    db
  }) => {
    test.setTimeout(90_000)
    const fixture = await createApplicationFixture(db, 'E2E 応募一覧')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    await visit(secondCompanyPage, `/projects/${fixture.project.id}`)
    await expect(secondCompanyPage.getByRole('heading', { name: fixture.project.title })).toBeVisible()

    await secondCompanyPage.getByRole('button', { name: '応募する' }).click()
    await expect(secondCompanyPage.getByText('対応可能なユーザーを選択してください')).toBeVisible()

    await secondCompanyPage
      .locator('label')
      .filter({ hasText: fixture.applicantAssignee.display_name })
      .click()

    const responsePromise = secondCompanyPage.waitForResponse(
      (candidate) =>
        candidate.url().includes('/api/applications') && candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await secondCompanyPage.getByRole('button', { name: '応募を送信する' }).click()
    expect((await responsePromise).status()).toBe(201)

    await expect(secondCompanyPage.getByText('応募済み（審査中）')).toBeVisible()

    await visit(authenticatedPage, `/projects/${fixture.project.id}/applications`)
    await expect(
      authenticatedPage.getByRole('heading', { name: `応募管理: ${fixture.project.title}` })
    ).toBeVisible()
    await expect(authenticatedPage.getByText(fixture.applicantCompany.name)).toBeVisible()

    await expect
      .poll(() =>
        countNotifications(fixture.postingAdmin.id, 'new_application', fixture.project.id)
      )
      .toBe(1)
  })

  test('company A cannot apply to its own project', async ({ authenticatedPage, db }) => {
    const fixture = await createApplicationFixture(db, 'E2E 自社応募')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await visit(authenticatedPage, `/projects/${fixture.project.id}`)

    await expect(authenticatedPage.getByRole('button', { name: '応募する' })).toHaveCount(0)

    const response = await postJsonInPage<{ error: string }>(authenticatedPage, '/api/applications', {
      projectId: fixture.project.id,
      assignedUserIds: [fixture.postingAdmin.id]
    })

    expect(response.status).toBe(400)
    expect(response.data?.error).toBe('Cannot apply to your own project')
  })

  test('company B cannot apply to the same project twice', async ({ secondCompanyPage, db }) => {
    const fixture = await createApplicationFixture(db, 'E2E 重複応募')

    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    const firstResponse = await postJsonInPage<{ application: { id: string } }>(
      secondCompanyPage,
      '/api/applications',
      {
        projectId: fixture.project.id,
        assignedUserIds: [fixture.applicantAssignee.id]
      }
    )
    expect(firstResponse.status).toBe(201)

    const duplicateResponse = await postJsonInPage<{ error: string }>(
      secondCompanyPage,
      '/api/applications',
      {
        projectId: fixture.project.id,
        assignedUserIds: [fixture.applicantAssignee.id]
      }
    )

    expect(duplicateResponse.status).toBe(409)
    expect(duplicateResponse.data?.error).toBe('Already applied to this project')
  })
})
