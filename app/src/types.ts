export type Card = {
  id: string; category: string; subcategory: string; question: string; answer: string;
  explanation: string; example?: string; tags: string[]; sourceImage: string; sourceDescription: string;
}
export type ReviewRecord = { cardId: string; rating: number; reviewedAt: string; due: string }
export type Settings = { newLimit: number; reviewLimit: number; desiredRetention: number; theme: 'dark' | 'light' }
export const DEFAULT_SETTINGS: Settings = { newLimit: 20, reviewLimit: 200, desiredRetention: .9, theme: 'dark' }
