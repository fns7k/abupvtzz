import localFont from 'next/font/local'
import './globals.css'
const archivo = localFont({
  src: './archivo.woff2',
  weight: '100 900',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
})
export const metadata = {
  title: 'Casa Vitazza — Showroom 3D · ABUP 2027',
  description:
    'Conheça Folhas e Zafira, duas peças brasileiras em vidro 100% reciclado. Visite a Casa Vitazza em 3D.',
}
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#243629',
  viewportFit: 'cover',
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={archivo.className}>{children}</body>
    </html>
  )
}
