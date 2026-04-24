import { generateKyujinBoxFeed } from '@/lib/feed/kyujinbox'
import { logger } from '@/lib/monitoring'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const xml = await generateKyujinBoxFeed()

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=600',
      },
    })
  } catch (err) {
    logger.error('Failed to generate kyujinbox feed', {
      service: 'kyujinbox-feed',
      action: 'generate_feed',
      error: err,
    })

    const errorXml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<error>',
      '  <message>Internal Server Error</message>',
      '</error>',
    ].join('\n')

    return new Response(errorXml, {
      status: 500,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  }
}
