// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { normalizeAttributionFilters } from '@/lib/admin/attribution/filters'

describe('normalizeAttributionFilters', () => {
  it('normalizes valid filter input into the shared query contract', () => {
    expect(
      normalizeAttributionFilters({
        startDate: '2026-03-01',
        endDate: '2026-03-31',
        sourceTypes: ['paid', 'paid', 'seo', 'invalid'],
        utmCampaign: '  spring-campaign  ',
        searchKeyword: '  reform  ',
        matchedOnly: 'true',
        touchpointType: 'latest_touch',
      })
    ).toEqual({
      startDate: '2026-03-01',
      endDate: '2026-03-31',
      sourceTypes: ['paid', 'seo'],
      utmCampaign: 'spring-campaign',
      searchKeyword: 'reform',
      matchedOnly: true,
      touchpointType: 'latest_touch',
    })
  })

  it('falls back to defaults when values are blank or invalid', () => {
    expect(
      normalizeAttributionFilters({
        startDate: 'not-a-date',
        endDate: '',
        sourceTypes: ['bogus'],
        utmCampaign: '   ',
        searchKeyword: null,
        matchedOnly: 'nope',
        touchpointType: 'nope',
      })
    ).toEqual({
      startDate: null,
      endDate: null,
      sourceTypes: [],
      utmCampaign: null,
      searchKeyword: null,
      matchedOnly: false,
      touchpointType: 'first_touch',
    })
  })

  it('accepts singular sourceType input and boolean matchedOnly input', () => {
    expect(
      normalizeAttributionFilters({
        sourceType: 'referral',
        matchedOnly: true,
      })
    ).toEqual({
      startDate: null,
      endDate: null,
      sourceTypes: ['referral'],
      utmCampaign: null,
      searchKeyword: null,
      matchedOnly: true,
      touchpointType: 'first_touch',
    })
  })
})
