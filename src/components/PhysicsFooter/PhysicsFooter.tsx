'use client'

import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { useAppStore } from '@/store/useAppStore'
import { FooterPhysics } from '@/three/FooterPhysics'
import './PhysicsFooter.css'

const message = 'Olá, Vitazza! Gostaria de receber o catálogo da ABUP 2027.'
const whatsapp = 'https://wa.me/5511965920053?text=' + encodeURIComponent(message)
const email = 'atendimento@vitazza.com.br'
const links = [
  ['Site oficial Vitazza', 'https://vitazza.com.br/site/'],
  ['Loja Vitazza', 'https://vitazza.com.br/site/loja/'],
  ['@vitazza_oficial', 'https://www.instagram.com/vitazza_oficial/'],
]

// A four-module quiet zone keeps the QR readable on the exhibition screen.
const { modules } = QRCode.create(whatsapp, { errorCorrectionLevel: 'M' })
const qrPath = Array.from(modules.data, (bit, i) =>
  bit ? 'M' + (i % modules.size) + ' ' + Math.floor(i / modules.size) + 'h1v1h-1z' : '',
).join('')

export function PhysicsFooter({ onModalChange }: { onModalChange: (open: boolean) => void }) {
  const { activeChapter } = useAppStore()
  const stage = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const physics = useRef<FooterPhysics | null>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (activeChapter !== 4 || !stage.current) return
    const container = stage.current
    const root = document.documentElement
    let frame = 0
    const tick = (time: number) => {
      const progress = Number(root.style.getPropertyValue('--end'))
      if (progress > 0.25 && !physics.current) {
        physics.current = new FooterPhysics(container)
        setVisible(true)
      } else if (progress <= 0.15 && physics.current) {
        dialog.current?.close()
        physics.current.dispose()
        physics.current = null
        setVisible(false)
      }
      if (!dialog.current?.open) physics.current?.step(time)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      dialog.current?.close()
      physics.current?.dispose()
      physics.current = null
      setVisible(false)
    }
  }, [activeChapter])

  return (
    <footer className="vit-end" inert={!visible || activeChapter !== 4} aria-label="Contato Vitazza">
      <div className="vit-end-invite">
        <p>Atendimento comercial</p>
        <h2>Leve a coleção para sua loja.</h2>
        <button
          className="vit-end-action"
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            dialog.current?.showModal()
            onModalChange(true)
          }}
        >
          Solicitar Catálogo ABUP 2027
          <svg viewBox="0 0 24 24" aria-hidden="true" width="18" height="18">
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </button>
      </div>
      <div className="vit-end-stage" ref={stage} role="group" aria-label="Vitazza em letras interativas">
        <span className="vit-end-hint" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="19"
            height="19"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8.5 14V5a1.5 1.5 0 0 1 3 0v6-2a1.5 1.5 0 0 1 3 0v2.5V10a1.5 1.5 0 0 1 3 0v2-1a1.5 1.5 0 0 1 3 0v4a6.5 6.5 0 0 1-6.5 6.5h-1.5c-2 0-3.4-.6-4.8-2.3L3.8 14a1.6 1.6 0 0 1 2.4-2.1Z" />
          </svg>
          Arraste as letras
        </span>
        {Array.from('VITAZZA', (letter, index) => (
          <button key={index} type="button" data-letter={letter} aria-label={'Lançar a letra ' + letter}>
            {letter}
          </button>
        ))}
      </div>
      <div className="vit-end-base">
        <span>Mogi das Cruzes · SP</span>
        <nav aria-label="Canais oficiais da Vitazza">
          {links.map(([name, url]) => (
            <a href={url} key={url} target="_blank" rel="noopener noreferrer">
              {name}
              <svg viewBox="0 0 16 16" aria-hidden="true" width="14" height="14">
                <path d="M3.5 12.5l9-9m-8 0h8v8" />
              </svg>
            </a>
          ))}
        </nav>
        <button type="button" className="vit-end-replay" onClick={() => physics.current?.replay()}>
          <svg viewBox="0 0 24 24" aria-hidden="true" width="17" height="17">
            <path d="M4 4v6h6M4.35 9a8.5 8.5 0 1 1-.1 5" />
          </svg>
          Soltar letras de novo
        </button>
      </div>
      <dialog
        className="vit-end-dialog"
        ref={dialog}
        aria-labelledby="vit-end-catalog"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close()
        }}
        onClose={() => onModalChange(false)}
      >
        <div className="vit-end-contact">
          <button
            className="vit-end-close"
            aria-label="Fechar"
            type="button"
            onClick={() => dialog.current?.close()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" width="20" height="20">
              <path d="M5 5l14 14M5 19 19 5" />
            </svg>
          </button>
          <p>Vitazza · Comercial</p>
          <h2 id="vit-end-catalog">Catálogo ABUP 2027</h2>
          <span>Leia o QR Code com a câmera do celular ou abra o WhatsApp para pedir o catálogo.</span>
          <svg
            className="vit-end-qr"
            viewBox={[-4, -4, modules.size + 8, modules.size + 8].join(' ')}
            shapeRendering="crispEdges"
            role="img"
            aria-label="QR Code do WhatsApp da Vitazza"
          >
            <path d={qrPath} fill="currentColor" />
          </svg>
          <a className="vit-end-action" href={whatsapp} target="_blank" rel="noopener noreferrer">
            Abrir WhatsApp
            <svg viewBox="0 0 16 16" aria-hidden="true" width="16" height="16">
              <path d="M3.5 12.5l9-9m-8 0h8v8" />
            </svg>
          </a>
          <span>+55 (11) 96592-0053</span>
          <a
            className="vit-end-email"
            href={
              'mailto:' +
              email +
              '?subject=Cat%C3%A1logo%20ABUP%202027&body=' +
              encodeURIComponent(message)
            }
          >
            {email}
          </a>
        </div>
      </dialog>
    </footer>
  )
}
