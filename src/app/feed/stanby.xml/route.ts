import { createAdminClient } from '@/lib/supabase/admin'
import { generateStanbyFeed, type StanbyJobData } from '@/lib/feed/stanby-generator'
import { logger } from '@/lib/monitoring'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const supabase = createAdminClient()

    const { data, error } = await supabase
      .from('job_postings')
      .select(
        'reference_number, title, description, state, city, station, salary, job_type, benefits, insurance, prevent_smoke, working_hours, holiday, contract_period, education, trial_period, business_contents, job_information, image_urls, expires_at, companies!inner(name, address)'
      )
      .eq('status', 'published')
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('published_at', { ascending: false })

    if (error) {
      throw new Error(`Failed to fetch job postings: ${error.message}`)
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

    const REQUIRED_FIELDS = [
      'reference_number', 'title', 'description', 'state', 'city',
      'salary', 'job_type', 'benefits', 'insurance', 'prevent_smoke',
      'working_hours', 'holiday', 'contract_period',
    ] as const

    const jobs: StanbyJobData[] = (data ?? [])
      .filter((row: Record<string, unknown>) => {
        if (row.companies === null) return false
        const missing = REQUIRED_FIELDS.filter((f) => !row[f])
        if (missing.length > 0) {
          logger.warn('Skipping stanby feed job with missing required fields', {
            service: 'stanby-feed',
            action: 'filter_feed_jobs',
            referenceNumber: row.reference_number ?? row.id,
            missingFields: missing,
          })
          return false
        }
        const company = row.companies as { name: string; address: string }
        if (!company.name || !company.address) {
          logger.warn('Skipping stanby feed job with missing company fields', {
            service: 'stanby-feed',
            action: 'filter_feed_jobs',
            referenceNumber: row.reference_number,
          })
          return false
        }
        return true
      })
      .map((row: Record<string, unknown>) => {
        const company = row.companies as { name: string; address: string }
        return {
          referenceNumber: row.reference_number as string,
          title: row.title as string,
          description: row.description as string,
          state: row.state as string,
          city: row.city as string,
          station: (row.station as string | null) ?? null,
          salary: row.salary as string,
          jobType: row.job_type as string,
          benefits: row.benefits as string,
          insurance: row.insurance as string,
          preventSmoke: row.prevent_smoke as string,
          workingHours: row.working_hours as string,
          holiday: row.holiday as string,
          contractPeriod: row.contract_period as string,
          education: (row.education as string | null) ?? null,
          trialPeriod: (row.trial_period as string | null) ?? null,
          businessContents: (row.business_contents as string | null) ?? null,
          jobInformation: (row.job_information as string | null) ?? null,
          imageUrls: (row.image_urls as string[]) ?? [],
          expiresAt: (row.expires_at as string | null) ?? null,
          companyName: company.name,
          companyAddress: company.address,
        }
      })

    const xml = generateStanbyFeed(jobs, baseUrl)

    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, s-maxage=3600, stale-while-revalidate=600',
      },
    })
  } catch (err) {
    logger.error('Failed to generate stanby feed', {
      service: 'stanby-feed',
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
