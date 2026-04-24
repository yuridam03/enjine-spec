import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://enjine.app'

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/company/',
        '/profile/',
        '/messages/',
        '/notifications/',
        '/settings/',
        '/dashboard/',
        '/admin/',
        '/auth/',
        '/search/',
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
