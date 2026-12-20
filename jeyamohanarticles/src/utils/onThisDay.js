const ON_THIS_DAY_API = 'https://api.wikimedia.org/feed/v1/wikipedia/en/onthisday'
const WIKIPEDIA_HOST = 'en.wikipedia.org'
const CATEGORIES = ['holidays', 'events', 'births']
const DISTRESSING_CONTENT = /\b(?:war|murder|attack|killed|killings?|stabb(?:ed|ing)|bomb(?:ing)?|massacre|genocide|holocaust|terror(?:ism|ist)?|assault|rape|crash(?:es)?|fatal(?:ity|ities)?|death|died|shoot(?:ing|out)|invasion|battle|violence|violent|slavery|suicide|disaster|torture|abuse|injur(?:ed|y|ies)|accident|victim|kidnap(?:ped|ping)?|robbery|theft|stolen|riot|clash(?:es)?|military|armed forces|combat|warfare|firearms?)\b/i

function safeWikipediaUrl(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.hostname !== WIKIPEDIA_HOST || !url.pathname.startsWith('/wiki/')) {
      return null
    }
    return url.href
  } catch {
    return null
  }
}

function evenlySample(entries, count) {
  if (entries.length <= count) return entries
  if (count === 1) return [entries[Math.floor((entries.length - 1) / 2)]]
  return Array.from({ length: count }, (_, index) => entries[
    Math.round(index * (entries.length - 1) / (count - 1))
  ])
}

function categoryEntries(category, values) {
  if (!Array.isArray(values)) return []

  return values.flatMap((item) => {
    if (typeof item?.text !== 'string' || !item.text.trim() || !Array.isArray(item.pages)) return []
    const page = item.pages.find((candidate) => safeWikipediaUrl(candidate?.content_urls?.desktop?.page))
    if (!page) return []

    const href = safeWikipediaUrl(page.content_urls.desktop.page)
    const title = typeof page.title === 'string' && page.title.trim()
      ? page.title.replaceAll('_', ' ').trim()
      : item.text.trim()
    if (!href || DISTRESSING_CONTENT.test(`${title} ${item.text}`)) return []

    return [{
      href,
      title,
      summary: item.text.trim(),
      category,
    }]
  })
}

export function selectOnThisDayEntries(payload) {
  if (!payload || !CATEGORIES.some((category) => Array.isArray(payload[category]))) {
    throw new Error('The daily highlights response was invalid.')
  }

  const entriesByCategory = Object.fromEntries(CATEGORIES.map((category) => [
    category,
    categoryEntries(category, payload[category]),
  ]))
  const seenLinks = new Set()
  const unique = (entries) => entries.filter((entry) => {
    if (seenLinks.has(entry.href)) return false
    seenLinks.add(entry.href)
    return true
  })
  const selected = [
    ...evenlySample(unique(entriesByCategory.holidays), 1),
    ...evenlySample(unique(entriesByCategory.events), 2),
    ...evenlySample(unique(entriesByCategory.births), 1),
  ]
  const remaining = unique([
    ...entriesByCategory.holidays,
    ...entriesByCategory.events,
    ...entriesByCategory.births,
  ])

  for (const entry of remaining) {
    if (selected.length >= 4) break
    selected.push(entry)
  }

  return selected.slice(0, 4)
}

export async function fetchOnThisDayEntries(date, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new TypeError('A valid date is required to load daily highlights.')
  }
  if (typeof fetchImpl !== 'function') {
    throw new Error('This browser does not support loading daily highlights.')
  }

  const month = date.getMonth() + 1
  const day = date.getDate()
  const payloads = await Promise.all(CATEGORIES.map(async (category) => {
    const response = await fetchImpl(`${ON_THIS_DAY_API}/${category}/${month}/${day}`, {
      headers: { Accept: 'application/json' },
      signal,
    })
    if (!response.ok) {
      throw new Error(`The daily highlights service returned ${response.status}.`)
    }
    const payload = await response.json()
    if (!Array.isArray(payload?.[category])) {
      throw new Error('The daily highlights response was invalid.')
    }
    return [category, payload[category]]
  }))

  return selectOnThisDayEntries(Object.fromEntries(payloads))
}
