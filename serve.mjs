import { createServer } from 'node:http'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const folder = fileURLToPath(new URL('./out/', import.meta.url))
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
}
const port = Number(process.env.PORT || 3000)
const host = process.env.HOSTNAME_BIND || '127.0.0.1'
createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405)
      res.end()
      return
    }
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const file = resolve(folder, '.' + (path.endsWith('/') ? path + 'index.html' : path))
    if (!file.startsWith(resolve(folder) + sep)) throw Error()
    const info = await stat(file)
    if (!info.isFile()) throw Error()
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
    res.setHeader('Content-Length', info.size)
    if (file.endsWith('.zip')) res.setHeader('Content-Disposition', 'attachment')
    if (req.method === 'HEAD') {
      res.end()
      return
    }
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    res.writeHead(404)
    res.end('Página não encontrada')
  }
}).listen(port, host, () => console.log('Casa Vitazza em http://' + host + ':' + port))
