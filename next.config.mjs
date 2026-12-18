const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '')
const models = {
  folhas: 'hero_folhas.glb',
  zafira: 'hero_zafira.glb',
  galeria: 'galeria.glb',
  sala: 'sala.glb',
}
export default {
  output: 'export',
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  devIndicators: false,
  reactStrictMode: true,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_MODELS: JSON.stringify(models) },
  ...(process.env.CODEX_PREVIEW_HOST ? { allowedDevOrigins: [process.env.CODEX_PREVIEW_HOST] } : {}),
}
