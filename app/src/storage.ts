import { openDB } from 'idb'
import { cards } from './cards'
import { DEFAULT_SETTINGS, type ReviewRecord, type Settings } from './types'

const dbPromise = openDB('linux-study-fsrs7', 1, {
  upgrade(db) {
    db.createObjectStore('states', { keyPath: 'cardId' })
    db.createObjectStore('reviews', { keyPath: 'id', autoIncrement: true })
    db.createObjectStore('settings')
  },
})

export async function loadAll() {
  const db = await dbPromise
  const [states, reviews, savedSettings] = await Promise.all([
    db.getAll('states'), db.getAll('reviews'), db.get('settings', 'app'),
  ])
  return { states: new Map(states.map((s: any) => [s.cardId, s.card])), reviews: reviews as ReviewRecord[], settings: { ...DEFAULT_SETTINGS, ...savedSettings } }
}
export async function saveReview(cardId: string, card: unknown, review: Omit<ReviewRecord, 'cardId'>) {
  const db = await dbPromise
  const tx = db.transaction(['states', 'reviews'], 'readwrite')
  await Promise.all([tx.objectStore('states').put({ cardId, card }), tx.objectStore('reviews').add({ cardId, ...review })])
  await tx.done
}
export async function saveSettings(settings: Settings) { (await dbPromise).put('settings', settings, 'app') }
export async function resetData() {
  const db = await dbPromise
  const tx = db.transaction(['states', 'reviews'], 'readwrite')
  await Promise.all([tx.objectStore('states').clear(), tx.objectStore('reviews').clear(), tx.done])
}
export async function exportData() {
  const db = await dbPromise
  return { format: 'linux-study-backup', version: 1, exportedAt: new Date().toISOString(), cards, states: await db.getAll('states'), reviews: await db.getAll('reviews'), settings: await db.get('settings', 'app') ?? DEFAULT_SETTINGS }
}
export async function importData(data: any) {
  if (data?.format !== 'linux-study-backup' || !Array.isArray(data.states) || !Array.isArray(data.reviews)) throw new Error('バックアップJSONの形式が正しくありません。')
  const db = await dbPromise
  const tx = db.transaction(['states', 'reviews', 'settings'], 'readwrite')
  await Promise.all([tx.objectStore('states').clear(), tx.objectStore('reviews').clear()])
  for (const row of data.states) {
    const card = { ...row.card }
    for (const key of ['dueAt', 'lastReviewAt']) if (typeof card[key] === 'string') card[key] = new Date(card[key])
    await tx.objectStore('states').put({ ...row, card })
  }
  for (const row of data.reviews) { const { id, ...review } = row; await tx.objectStore('reviews').add(review) }
  await tx.objectStore('settings').put({ ...DEFAULT_SETTINGS, ...data.settings }, 'app')
  await tx.done
}
