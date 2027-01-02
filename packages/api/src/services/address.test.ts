import assert from 'node:assert/strict'
import { afterEach, mock, test } from 'node:test'

import { getAddressAutocomplete } from './address'

const initialKey = process.env.GOOGLE_PLACES_API_KEY
afterEach(() => {
  mock.restoreAll()
  if (initialKey === undefined) delete process.env.GOOGLE_PLACES_API_KEY
  else process.env.GOOGLE_PLACES_API_KEY = initialKey
})

for (const key of [undefined, '']) {
  test(`without a key (${JSON.stringify(key)}) nothing is suggested and nothing is asked`, async () => {
    if (key === undefined) delete process.env.GOOGLE_PLACES_API_KEY
    else process.env.GOOGLE_PLACES_API_KEY = key
    const fetch = mock.method(globalThis, 'fetch', async () => Response.json({}))

    assert.deepEqual(await getAddressAutocomplete({ query: 'Musterweg 5' }), { suggestions: [] })
    assert.equal(fetch.mock.callCount(), 0)
  })
}

test('with a key, a failing lookup is still an error', async () => {
  process.env.GOOGLE_PLACES_API_KEY = 'test'
  mock.method(globalThis, 'fetch', async () => Response.json({ error: {} }, { status: 403 }))

  await assert.rejects(getAddressAutocomplete({ query: 'Musterweg 5' }))
})
