import { expect } from '@playwright/test'
import { test } from '../fixtures'
import {
  createMatchedApplicationFixture,
  getLatestMessageReadByUserIds,
  loginAsDatabaseUser,
  postJsonInPage
} from '../helpers/application-matching'
import { visit } from '../helpers/navigation'

test.describe('chat flow', () => {
  test('company A sends a message and company B sees it in the chat list', async ({
    authenticatedPage,
    secondCompanyPage,
    db
  }) => {
    test.setTimeout(90_000)
    const fixture = await createMatchedApplicationFixture(db, 'E2E 初回送信')
    const message = `E2E メッセージ ${Date.now()}`

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    await visit(authenticatedPage, `/messages/${fixture.chatRoomId}`)
    const responsePromise = authenticatedPage.waitForResponse(
      (candidate) =>
        candidate.url().includes(`/api/chat-rooms/${fixture.chatRoomId}/messages`) &&
        candidate.request().method() === 'POST',
      { timeout: 30_000 }
    )

    await authenticatedPage.getByPlaceholder('メッセージを入力...').fill(message)
    await authenticatedPage.getByRole('button', { name: '送信' }).click()
    expect((await responsePromise).status()).toBe(201)

    await expect(authenticatedPage.getByText(message)).toBeVisible()

    await visit(secondCompanyPage, '/messages')
    const chatRoomLink = secondCompanyPage.locator(`a[href="/messages/${fixture.chatRoomId}"]`)
    await expect(chatRoomLink).toContainText(fixture.project.title)
    await expect(chatRoomLink).toContainText(message)
  })

  test('company B opening the chat marks messages as read', async ({
    authenticatedPage,
    secondCompanyPage,
    db
  }) => {
    const fixture = await createMatchedApplicationFixture(db, 'E2E 既読更新')
    const message = `E2E 既読メッセージ ${Date.now()}`

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    const sendResponse = await postJsonInPage<{ message: { id: string } }>(
      authenticatedPage,
      `/api/chat-rooms/${fixture.chatRoomId}/messages`,
      { content: message }
    )
    expect(sendResponse.status).toBe(201)

    await visit(secondCompanyPage, `/messages/${fixture.chatRoomId}`)
    await expect(secondCompanyPage.getByText(message)).toBeVisible()

    await expect
      .poll(() => getLatestMessageReadByUserIds(fixture.chatRoomId))
      .toContain(fixture.applicantAdmin.id)
  })

  test('chat list shows the latest message and unread count for company B', async ({
    authenticatedPage,
    secondCompanyPage,
    db
  }) => {
    const fixture = await createMatchedApplicationFixture(db, 'E2E 未読件数')
    const firstMessage = `E2E 最初のメッセージ ${Date.now()}`
    const lastMessage = `E2E 最新メッセージ ${Date.now() + 1}`

    await loginAsDatabaseUser(authenticatedPage, fixture.postingAdmin)
    await loginAsDatabaseUser(secondCompanyPage, fixture.applicantAdmin)

    const firstResponse = await postJsonInPage<{ message: { id: string } }>(
      authenticatedPage,
      `/api/chat-rooms/${fixture.chatRoomId}/messages`,
      { content: firstMessage }
    )
    expect(firstResponse.status).toBe(201)

    const secondResponse = await postJsonInPage<{ message: { id: string } }>(
      authenticatedPage,
      `/api/chat-rooms/${fixture.chatRoomId}/messages`,
      { content: lastMessage }
    )
    expect(secondResponse.status).toBe(201)

    await visit(secondCompanyPage, '/messages')

    const chatRoomLink = secondCompanyPage.locator(`a[href="/messages/${fixture.chatRoomId}"]`)
    await expect(chatRoomLink).toContainText(fixture.project.title)
    await expect(chatRoomLink).toContainText(lastMessage)
    await expect(chatRoomLink).toContainText('2')
  })
})
