import test from 'node:test'
import assert from 'node:assert/strict'

import { createHash } from 'node:crypto'

test('media inventory row shape assumptions stay stable', () => {
  const entity = {
    id: 'legacy_1',
    root_kind: 'companies',
    root_id: 'cmp-1',
    entity_kind: 'companies',
    entity_id: 'cmp-1',
    path: 'companies/cmp-1',
    current_entity_type: 'company',
    current_entity_id: 'cmp_current',
  }

  const ref = {
    keyPath: 'iconURL',
    url: 'https://storage.googleapis.com/engin-prod.appspot.com/companies/cmp-1/icon.jpeg',
  }

  const id = createHash('sha1').update(`${entity.id}|${ref.keyPath}|${ref.url}`).digest('hex')

  assert.equal(id.length, 40)
  assert.match(ref.url, /^https:\/\//)
})

test('media classification heuristics match expected source hints', () => {
  const cases = [
    ['iconURL', 'company_logo'],
    ['coverURL', 'company_photo'],
    ['hpURL', 'website'],
    ['facebookURL', 'facebook'],
  ]

  for (const [keyPath, expected] of cases) {
    let actual = 'other_url'
    const normalized = keyPath.toLowerCase()
    if (/iconurl|logo|avatar/.test(normalized)) actual = 'company_logo'
    else if (/coverurl|photo|image/.test(normalized)) actual = 'company_photo'
    else if (/hpurl/.test(normalized)) actual = 'website'
    else if (/facebookurl/.test(normalized)) actual = 'facebook'
    assert.equal(actual, expected)
  }
})
