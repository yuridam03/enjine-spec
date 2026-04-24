import { expect } from '@playwright/test'
import { test } from '../fixtures'
import { visit } from '../helpers/navigation'

test.describe('public project search flow', () => {
  test('published project list shows seeded projects', async ({ page }) => {
    await visit(page, '/projects')

    await expect(page.getByRole('heading', { name: '案件一覧' })).toBeVisible()
    await expect(page.getByText('渋谷区マンション改修工事')).toBeVisible()
    await expect(page.getByText('新築オフィスビル電気工事')).toBeVisible()
  })

  test('filters published projects by area and job category', async ({ page }) => {
    await visit(page, '/projects?area=%E6%9D%B1%E4%BA%AC%E9%83%BD&category=%E5%A4%A7%E5%B7%A5')

    await expect(page.getByText('渋谷区マンション改修工事')).toBeVisible()
    await expect(page.getByText('新築オフィスビル電気工事')).not.toBeVisible()
  })
})
