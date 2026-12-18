import { useSyncExternalStore } from 'react';
import type { ProductId } from '@/data/products';

export type LightPreset = 'golden' | 'studio' | 'gallery';
export type QualityMode = 'high' | 'eco';

export interface AppState {
  loadingProgress: number;
  activeChapter: number;
  inspectedPiece: ProductId | null;
  lightPreset: LightPreset;
  moldView: boolean;
  soundEnabled: boolean;
  autoTour: boolean;
  quality: QualityMode;
}

let state: AppState = {
  loadingProgress: 0,
  activeChapter: 0,
  inspectedPiece: null,
  lightPreset: 'golden',
  moldView: false,
  soundEnabled: false,
  autoTour: false,
  quality: 'high',
};

const listeners = new Set<() => void>();

export const appStore = {
  getState: (): AppState => state,
  setState: (patch: Partial<AppState> | ((prev: AppState) => Partial<AppState>)): void => {
    const nextPatch = typeof patch === 'function' ? patch(state) : patch;
    state = { ...state, ...nextPatch };
    listeners.forEach((listener) => listener());
  },
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useAppStore<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(
    appStore.subscribe,
    () => selector(appStore.getState()),
    () => selector(state),
  );
}
