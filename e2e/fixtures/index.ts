import { test as base, type Page } from '@playwright/test'
import { loginAsAdmin, loginAsUser, seededUserSessions } from '../helpers/auth'
import { DatabaseHelper } from '../helpers/db'

type E2EFixtures = {
  authenticatedPage: Page
  adminPage: Page
  secondCompanyPage: Page
  db: DatabaseHelper
}

export const test = base.extend<E2EFixtures>({
  authenticatedPage: async ({ browser }, runFixture) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await loginAsUser(page)

    try {
      await runFixture(page)
    } finally {
      await context.close()
    }
  },

  adminPage: async ({ browser }, runFixture) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await loginAsAdmin(page)

    try {
      await runFixture(page)
    } finally {
      await context.close()
    }
  },

  secondCompanyPage: async ({ browser }, runFixture) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    await loginAsUser(page, seededUserSessions.secondCompanyAdmin)

    try {
      await runFixture(page)
    } finally {
      await context.close()
    }
  },

  db: async ({}, runFixture) => {
    const db = new DatabaseHelper()

    try {
      await runFixture(db)
    } finally {
      await db.cleanup()
    }
  }
})
