import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRemediationPayload } from './repair_company_structured_fields.mjs'

test('buildRemediationPayload clears malformed current source-backed fields when source is unusable', () => {
  const payload = buildRemediationPayload(
    {
      postal_code: '260-0041',
      prefecture: '千葉県',
      city: null,
      street_address: '東千葉',
      building: null,
      contact_phone: '080-5016-2017',
      contact_email: null,
      contact_person: 'ユルドゥルム オメル',
      contact_notes: null,
    },
    {
      address: '千葉県千葉市中央区東千葉',
      contact_info: '電話: 080-5016-2017 / メール: 1isshin21@gmail / 担当: ユルドゥルム オメル',
      postal_code: '260-0041',
      prefecture: '千葉県',
      city: '市中央区',
      street_address: '東千葉',
      building: null,
      contact_phone: '080-5016-2017',
      contact_email: '1isshin21@gmail',
      contact_person: 'ユルドゥルム オメル',
      contact_notes: null,
    },
    {}
  )

  assert.equal(payload.contact_email, null)
  assert.ok(!payload.contact_info.includes('メール:'))
  assert.ok(payload.contact_info.includes('電話: 080-5016-2017'))
})

test('buildRemediationPayload respects explicit null when recomputing formatted fields', () => {
  const payload = buildRemediationPayload(
    {
      postal_code: null,
      prefecture: null,
      city: null,
      street_address: '2-chōme-3-10 Makizukadai, Minami Ward, Sakai',
      building: null,
      contact_phone: '090-3052-4591',
      contact_email: null,
      contact_person: '高宮 仁志',
      contact_notes: null,
    },
    {
      address: 'Osaka0104 2-chōme-3-10 Makizukadai, Minami Ward, Sakai',
      contact_info: '電話: 090-3052-4591 / 担当: 高宮 仁志',
      postal_code: null,
      prefecture: 'Osaka0104',
      city: null,
      street_address: '2-chōme-3-10 Makizukadai, Minami Ward, Sakai',
      building: null,
      contact_phone: '090-3052-4591',
      contact_email: null,
      contact_person: '高宮 仁志',
      contact_notes: null,
    },
    {}
  )

  assert.equal(payload.prefecture, null)
  assert.equal(payload.address, '2-chōme-3-10 Makizukadai, Minami Ward, Sakai')
})
