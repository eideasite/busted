import assert from 'node:assert/strict'
import test from 'node:test'
import { fetchOnThisDayEntries, selectOnThisDayEntries } from './onThisDay.js'

function makeEvents(count) {
  return Array.from({ length: count }, (_, index) => ({
    text: `Highlight ${index + 1}`,
    year: 2000 + index,
    pages: [{
      title: `Article_${index + 1}`,
      content_urls: {
        desktop: { page: `https://en.wikipedia.org/wiki/Article_${index + 1}` },
      },
    }],
  }))
}

test('fetches date-specific categories and selects four linked previews', async () => {
  const requestUrls = []
  const entries = await fetchOnThisDayEntries(new Date(2026, 11, 20), {
    fetchImpl: async (url) => {
      requestUrls.push(url)
      const category = url.split('/').slice(-3, -2)[0]
      const payload = {
        holidays: makeEvents(1),
        events: makeEvents(8).map((event, index) => ({
          ...event,
          pages: [{
            title: `Event_${index + 1}`,
            content_urls: {
              desktop: { page: `https://en.wikipedia.org/wiki/Event_${index + 1}` },
            },
          }],
        })),
        births: makeEvents(1).map((event) => ({
          ...event,
          pages: [{
            title: 'Birth',
            content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Birth' } },
          }],
        })),
      }
      return { ok: true, json: async () => ({ [category]: payload[category] }) }
    },
  })

  assert.deepEqual(requestUrls.sort(), [
    'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/births/12/20',
    'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/events/12/20',
    'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday/holidays/12/20',
  ])
  assert.deepEqual(entries.map(({ title }) => title), [
    'Article 1',
    'Event 1',
    'Event 8',
    'Birth',
  ])
})

test('excludes duplicate, distressing, and non-Wikipedia links from highlights', () => {
  const entries = selectOnThisDayEntries({
    holidays: [
      ...makeEvents(1),
      makeEvents(1)[0],
      {
        text: 'External page',
        pages: [{
          title: 'External',
          content_urls: { desktop: { page: 'https://example.com/article' } },
        }],
      },
    ],
    events: [{
      text: 'A violent attack takes place',
      pages: [{
        title: 'A history article',
        content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/History' } },
      }],
    }],
  })

  assert.equal(entries.length, 1)
  assert.equal(entries[0].href, 'https://en.wikipedia.org/wiki/Article_1')
})

test('reports invalid responses and service failures', async () => {
  assert.throws(() => selectOnThisDayEntries({}), /response was invalid/)
  await assert.rejects(
    fetchOnThisDayEntries(new Date(2026, 11, 20), {
      fetchImpl: async () => ({ ok: false, status: 503 }),
    }),
    /returned 503/,
  )
})
