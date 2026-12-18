import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vitazza · Showroom 3D — ABUP 2027',
  description:
    'Showroom 3D interativo Vitazza para a feira ABUP 2027. Peças em vidro 100% reciclado natural: Centro de Mesa Folhas e Travessa Retangular com Pé Zafira.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f4f1ec',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
