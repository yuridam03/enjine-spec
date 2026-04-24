import { expect } from '@playwright/test'
import { test } from '../fixtures'
import {
  createPendingApplicationFixture,
  createMatchedApplicationFixture,
  getApplicationStatus,
  getChatRoomIdForProject,
  loginAsDatabaseUser
} from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

test.describe('matching flow', () => {
  test('project owner approves an application and a chat room is created', async ({
    authenticatedPage,
    db
  }) => {
    test.setTimeout(90_000)
    const fixture = await createPendingApplicationFixture(db, 'E2E 承認マッチ')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await visit(authenticatedPage, `/projects/${fixture.project.id}/applications`)
    const applicationCard = authenticatedPage
      .locator('div.rounded-lg.border')
      .filter({ hasText: fixture.applicantCompany.name })

    authenticatedPage.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    const responsePromise = authenticatedPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/applications/${fixture.application.id}/approve`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await applicationCard.getByRole('button', { name: '承認', exact: true }).click()
    expect((await responsePromise).status()).toBe(200)

    await expect(applicationCard.locator('span').filter({ hasText: /^承認済み$/ })).toBeVisible()
    await expect.poll(() => getApplicationStatus(fixture.application.id)).toBe('approved')
    await expect.poll(() => getChatRoomIdForProject(fixture.project.id)).not.toBeNull()
  })

  test('project owner rejects an application', async ({ authenticatedPage, db }) => {
    const fixture = await createPendingApplicationFixture(db, 'E2E 見送りマッチ')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await visit(authenticatedPage, `/projects/${fixture.project.id}/applications`)
    const applicationCard = authenticatedPage
      .locator('div.rounded-lg.border')
      .filter({ hasText: fixture.applicantCompany.name })

    authenticatedPage.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    const responsePromise = authenticatedPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/applications/${fixture.application.id}/reject`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await applicationCard.getByRole('button', { name: '見送り' }).click()
    expect((await responsePromise).status()).toBe(200)

    await expect(applicationCard.locator('span').filter({ hasText: /^見送り$/ })).toBeVisible()
    await expect.poll(() => getApplicationStatus(fixture.application.id)).toBe('rejected')
  })

  test('matched chat room appears in both company message lists', async ({
    authenticatedPage,
    secondCompanyPage,
    db
  }) => {
    const fixture = await createMatchedApplicationFixture(db, 'E2E 両社メッセージ一覧')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    await visit(authenticatedPage, '/messages')
    await expect(authenticatedPage.getByText(fixture.project.title)).toBeVisible()

    await visit(secondCompanyPage, '/messages')
    await expect(secondCompanyPage.getByText(fixture.project.title)).toBeVisible()
  })
})
