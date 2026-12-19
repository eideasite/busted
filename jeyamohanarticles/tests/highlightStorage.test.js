import assert from 'node:assert/strict'
import { test } from 'node:test'
import { saveHighlights } from '../src/services/highlightStorage.js'

test('retries opening highlight storage after a temporary IndexedDB failure', async () => {
  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  const originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  let openCalls = 0
  let fallbackWrites = 0

  Object.defineProperty(globalThis, 'indexedDB', {
    configurable: true,
    value: {
      open() {
        openCalls += 1
        const request = { result: null, error: new Error('temporary storage failure') }
        queueMicrotask(() => {
          if (openCalls === 1) {
            request.onerror()
            return
          }

          const storeNames = { contains: () => false }
          request.result = {
            objectStoreNames: storeNames,
            createObjectStore() {},
            transaction() {
              const transaction = {
                objectStore: () => ({ put() { queueMicrotask(() => transaction.oncomplete()) } }),
              }
              return transaction
            },
            close() {},
          }
          request.onupgradeneeded()
          request.onsuccess()
        })
        return request
      },
    },
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => null,
      setItem() {
        fallbackWrites += 1
        throw new Error('temporary fallback failure')
      },
      removeItem() {},
    },
  })

  try {
    const collections = [{ id: 'collection-1', title: 'Saved', items: [] }]
    assert.equal(await saveHighlights(collections), false)
    assert.equal(await saveHighlights(collections), true)
    assert.equal(openCalls, 2)
    assert.equal(fallbackWrites, 1)
  } finally {
    if (originalIndexedDB) Object.defineProperty(globalThis, 'indexedDB', originalIndexedDB)
    else delete globalThis.indexedDB
    if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage)
    else delete globalThis.localStorage
  }
})
