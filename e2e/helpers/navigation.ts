import type { Page } from '@playwright/test'

export async function visit(page: Page, url: string): Promise<void> {
  try {
    await page.goto(url, { waitUntil: 'commit' })
  } catch (error) {
    if (error instanceof Error && error.message.includes('net::ERR_ABORTED')) {
      return
    }
    throw error
  }
}
