import { useSyncExternalStore } from 'react'
export type Piece = 'folhas' | 'zafira'
export type Light = 'golden' | 'studio' | 'night'
export type State = {
  loadingProgress: number
  activeChapter: 1 | 2 | 3 | 4
  inspectedPiece: Piece | null
  lightPreset: Light
  moldView: boolean
  soundEnabled: boolean
  autoTour: boolean
  quality: 'alta' | 'eco'
}
const initial: State = {
  loadingProgress: 0,
  activeChapter: 1,
  inspectedPiece: null,
  lightPreset: 'golden',
  moldView: false,
  soundEnabled: false,
  autoTour: false,
  quality: 'alta',
}
let state = initial
const listeners = new Set<() => void>()
export const get = () => state
export function set(next: Partial<State>) {
  if (!(Object.keys(next) as (keyof State)[]).some((k) => state[k] !== next[k])) return
  state = { ...state, ...next }
  listeners.forEach((fn) => fn())
}
export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export function useAppStore() {
  return useSyncExternalStore(subscribe, get, () => initial)
}
