/**
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { JWT_COOKIE_NAME } from '@/lib/auth/jwt'
import { POST } from './route'

describe('POST /api/auth/logout', () => {
  it('returns success and clears the session cookie', async () => {
    const response = await POST()

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ success: true })
    expect(response.cookies.get(JWT_COOKIE_NAME)?.value).toBe('')

    const setCookie = response.headers.get('set-cookie')
    expect(setCookie).toContain(`${JWT_COOKIE_NAME}=;`)
    expect(setCookie).toContain('Max-Age=0')
    expect(setCookie).toContain('Path=/')
  })
})

