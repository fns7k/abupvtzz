// Usage after npm run build: node portable.mjs [destination.html]
// Bundle the exported Next.js page, its webpack chunks and all local media for file://.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { resolve, extname } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = fileURLToPath(new URL('./out/', import.meta.url))
const destination = resolve(process.argv[2] || 'Vitazza.html')
const read = url => readFileSync(out + url.split('?')[0])
const types = {
  '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.wasm': 'application/wasm',
  '.js': 'text/javascript', '.woff2': 'font/woff2', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream',
}
const mime = path => types[extname(path.split('?')[0])] || 'application/octet-stream'
const encode = (type, bytes) => 'data:' + type + ';base64,' + bytes.toString('base64')
const data = path => encode(mime(path), read(path))
const scripts = code => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
const files = {}
function collect(dir) {
  for (const item of readdirSync(out + dir, { withFileTypes: true })) {
    const path = dir + '/' + item.name
    if (item.isDirectory()) collect(path)
    else if (item.isFile()) files[path] = [mime(path), read(path).toString('base64')]
  }
}
for (const dir of ['/models', '/textures', '/images', '/draco', '/basis']) collect(dir)

let html = read('/index.html').toString()
html = html.replace(/<link rel="preload" as="script"[^>]*>/g, '')
// Replace preload and hydration URLs together so React uses the same resources.
const styleVars = new Map()
for (const match of html.matchAll(/<link [^>]*href="(\/[^"]+)"[^>]*>/g)) {
  const url = match[1]
  let uri
  if (url.endsWith('.css')) {
    const css = read(url).toString().replace(/url\(["']?(\/[^"')]+)["']?\)/g, (_, path) => {
      if (!files[path]) return 'url(' + data(path) + ')'
      styleVars.set(path, '--local-' + styleVars.size)
      return 'var(' + styleVars.get(path) + ')'
    })
    uri = encode('text/css', Buffer.from(css))
  } else uri = data(url)
  html = html.replaceAll(url, uri)
}

// Queue lazy chunks before the webpack runtime so imports never fetch scripts from disk.
const chunks = '/_next/static/chunks/'
const lazy = readdirSync(out + chunks)
  .filter(name => /^[\da-f]+\.[\da-f]+\.js$/.test(name))
  .map(name => scripts(read(chunks + name).toString())).join('')
if (!lazy.includes('__vitazzaFiles')) {
  throw new Error('O export precisa do resolvedor de arquivos locais. Execute npm run build antes de gerar a versão portátil.')
}
const init = scripts(`(() => {
  const map = window.__vitazzaFiles = Object.create(null)
  for (const [name, [type, encoded]] of Object.entries(${JSON.stringify(files)})) {
    const binary = atob(encoded), bytes = new Uint8Array(binary.length)
    for(let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    map[name] = URL.createObjectURL(new Blob([bytes], {type}))
  }
  const styles = document.createElement('style')
  styles.textContent = ':root{' + ${JSON.stringify([...styleVars])}.map(([path, prop]) => prop + ':url(' + map[path] + ')').join(';') + '}'
  document.head.appendChild(styles)
})();`)
// Keep async/defer/nomodule attributes and Next's original hydration payload.
html = html.replace(/<script src="(\/[^"]+)"([^>]*)><\/script>/g, (_, url, attrs) =>
  '<script src="' + data(url) + '"' + attrs + '></script>')
html = html.replace(/<meta charSet="utf-8"\/>/i, tag => tag + init + lazy)
if (!html.includes('window.__vitazzaFiles') || /(?:src|href)="\//.test(html)) {
  throw new Error('Formato do export alterado. Revise as referências locais antes de gerar o HTML.')
}
const fontLicense = read('/archivo-OFL.txt').toString()
html += '\n<!--\n' + fontLicense + '\n-->\n'
writeFileSync(destination, html)
console.log(destination, (Buffer.byteLength(html) / 1048576).toFixed(2), 'MiB')
