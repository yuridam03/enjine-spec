import { expect } from '@playwright/test'
import { test } from '../fixtures'
import {
  createMatchedApplicationFixture,
  getCompanyAverageRating,
  getReviewByProject,
  loginAsDatabaseUser,
  postJsonInPage
} from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

test.describe('review flow', () => {
  test('project owner closes the project and posts a review for the matched company', async ({
    authenticatedPage,
    db
  }) => {
    test.setTimeout(90_000)
    const fixture = await createMatchedApplicationFixture(db, 'E2E レビュー投稿')
    const comment = `E2E レビューコメント ${Date.now()}`

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await visit(authenticatedPage, `/projects/${fixture.project.id}`)

    authenticatedPage.once('dialog', async (dialog) => {
      await dialog.accept()
    })

    const closeResponsePromise = authenticatedPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/projects/${fixture.project.id}/close`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await authenticatedPage.getByRole('button', { name: '締切にする' }).click()
    expect((await closeResponsePromise).status()).toBe(200)

    await expect(authenticatedPage.getByText('この取引のレビューを投稿')).toBeVisible()
    await authenticatedPage.getByRole('button', { name: '5つ星' }).click()
    await authenticatedPage.getByPlaceholder('取引の感想やコメントを入力してください（任意）').fill(comment)

    const reviewResponsePromise = authenticatedPage.waitForResponse(
      (candidate) =>
        candidate.url().includes('/api/reviews') && candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await authenticatedPage.getByRole('button', { name: 'レビューを投稿する' }).click()
    expect((await reviewResponsePromise).status()).toBe(201)

    await expect(authenticatedPage.getByText('投稿済みレビュー')).toBeVisible()
    await expect
      .poll(() => getReviewByProject(fixture.project.id, fixture.postingCompany.id))
      .toMatchObject({
        rating: 5,
        comment
      })
    await expect.poll(() => getCompanyAverageRating(fixture.applicantCompany.id)).toBe(5)
  })

  test('reviews cannot be submitted before the project is closed', async ({
    authenticatedPage,
    db
  }) => {
    const fixture = await createMatchedApplicationFixture(db, 'E2E 締切前レビュー')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)

    const response = await postJsonInPage<{ error: string }>(authenticatedPage, '/api/reviews', {
      projectId: fixture.project.id,
      targetCompanyId: fixture.applicantCompany.id,
      rating: 4,
      comment: 'まだ締切前です'
    })

    expect(response.status).toBe(400)
    expect(response.data?.error).toBe('Reviews can only be submitted for closed projects')
  })

  test('the same company cannot review the same project twice', async ({
    authenticatedPage,
    db
  }) => {
    const fixture = await createMatchedApplicationFixture(db, 'E2E 重複レビュー')

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)

    const closeResponse = await postJsonInPage<{ project: { id: string } }>(
      authenticatedPage,
      `/api/projects/${fixture.project.id}/close`,
      {}
    )
    expect(closeResponse.status).toBe(200)

    const firstReview = await postJsonInPage<{ review: { id: string } }>(
      authenticatedPage,
      '/api/reviews',
      {
        projectId: fixture.project.id,
        targetCompanyId: fixture.applicantCompany.id,
        rating: 4,
        comment: '最初のレビュー'
      }
    )
    expect(firstReview.status).toBe(201)

    const duplicateReview = await postJsonInPage<{ error: string }>(
      authenticatedPage,
      '/api/reviews',
      {
        projectId: fixture.project.id,
        targetCompanyId: fixture.applicantCompany.id,
        rating: 3,
        comment: '2回目のレビュー'
      }
    )

    expect(duplicateReview.status).toBe(409)
    expect(duplicateReview.data?.error).toBe('Already reviewed this project')
  })
})
