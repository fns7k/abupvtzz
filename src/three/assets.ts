import { DefaultLoadingManager } from 'three'

declare global {
  interface Window {
    __vitazzaFiles?: Record<string, string>
  }
}
const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '')
export function asset(path: string) {
  if (typeof window !== 'undefined' && window.__vitazzaFiles?.[path]) {
    return window.__vitazzaFiles[path]
  }
  if (!basePath || !path.startsWith('/') || path.startsWith(basePath + '/')) {
    return path
  }
  return basePath + path
}
// When using the portable edition, resolve assets from local blobs; under a subpath, prefix with basePath.
if (typeof window !== 'undefined' && (window.__vitazzaFiles || basePath)) {
  DefaultLoadingManager.setURLModifier(asset)
}
