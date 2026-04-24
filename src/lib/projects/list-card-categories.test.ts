import { describe, expect, it } from 'vitest'
import { summarizeProjectCardCategories } from './list-card-categories'

describe('summarizeProjectCardCategories', () => {
  it('returns primary parent plus up to two child chips for repeated legacy categories', () => {
    expect(
      summarizeProjectCardCategories([
        '消防・防災工事_自火報',
        '消防・防災工事_点検保守',
        '消防・防災工事_消火設備',
        '消防・防災工事_非常放送',
      ]),
    ).toEqual({
      primaryLabel: '消防・防災工事',
      secondaryLabels: ['自火報', '点検保守'],
      overflowCount: 1,
    })
  })

  it('keeps a single simple category as the primary label', () => {
    expect(summarizeProjectCardCategories(['足場'])).toEqual({
      primaryLabel: '足場',
      secondaryLabels: [],
      overflowCount: 0,
    })
  })

  it('uses the deepest meaningful segment as the child chip', () => {
    expect(
      summarizeProjectCardCategories([
        '土木工事_土工_公共_道路_舗装_アスファルト',
        '土木工事_土工_公共_道路_舗装_コンクリート',
        '土木工事_土工_公共_橋梁',
      ]),
    ).toEqual({
      primaryLabel: '土木工事',
      secondaryLabels: ['アスファルト', 'コンクリート'],
      overflowCount: 0,
    })
  })

  it('filters suspicious values and returns empty summary when nothing safe remains', () => {
    expect(summarizeProjectCardCategories(['deadbeefdeadbeefdeadbeef'])).toEqual({
      primaryLabel: null,
      secondaryLabels: [],
      overflowCount: 0,
    })
  })
})
