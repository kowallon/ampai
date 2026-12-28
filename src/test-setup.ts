import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { cleanup } from '@testing-library/react'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach } from 'vitest'

// jsdom does not scroll.
Element.prototype.scrollIntoView = () => {}

// Every test starts with an empty database.
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
})

afterEach(cleanup)
