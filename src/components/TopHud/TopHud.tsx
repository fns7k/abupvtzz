import { useState, useEffect, useRef } from 'react'
import { useAppStore, set } from '@/store/useAppStore'
import { sound } from '@/audio/SoundEngine'
import { chapters, stops } from '@/data/products'
import { Icon } from '../symbols'
import './TopHud.css'

export function TopHud({ travel }: { travel: (p: number) => void }) {
  const { activeChapter: chapter, soundEnabled, inspectedPiece, autoTour, quality } = useAppStore()
  const [options, show] = useState(false)
  const [full, toggle] = useState(false)
  const [expandable, canExpand] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  useEffect(() => {
    canExpand(document.fullscreenEnabled)
    const changed = () => toggle(!!document.fullscreenElement)
    const dismiss = (e: Event) => {
      if (!area.current?.contains(e.target as Node)) show(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') show(false)
    }
    document.addEventListener('fullscreenchange', changed)
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('fullscreenchange', changed)
      document.removeEventListener('keydown', esc)
    }
  }, [])
  if (inspectedPiece) return null
  const fullscreen = () => {
    void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() =>
      canExpand(false),
    )
  }
  return (
    <header className={'hud' + (chapter === 4 ? ' on-paper' : '')}>
      <button className="wordmark" aria-label="Vitazza · Início" onClick={() => travel(0)}>
        <span>VITAZZA</span>
        <small>ABUP 2027</small>
      </button>
      <nav className="chapter-nav" aria-label="Capítulos">
        {chapters.map((title, i) => (
          <button
            key={title}
            aria-current={chapter === i + 1 ? 'step' : undefined}
            onClick={() => travel(stops[i])}
          >
            <span>0{i + 1}</span>
            {title}
          </button>
        ))}
      </nav>
      <div className="actions">
        <button
          aria-pressed={soundEnabled}
          title={soundEnabled ? 'Desligar som' : 'Ligar som'}
          aria-label={soundEnabled ? 'Desligar som' : 'Ligar som'}
          onClick={() => {
            sound.enable(!soundEnabled)
            set({ soundEnabled: !soundEnabled })
            sound.hover()
          }}
        >
          <Icon name={soundEnabled ? 'on' : 'off'} size={18} />
          <span>Som {soundEnabled ? 'on' : 'off'}</span>
        </button>
        <button
          aria-pressed={autoTour}
          aria-label={autoTour ? 'Pausar tour automático' : 'Iniciar tour automático'}
          title={autoTour ? 'Pausar tour automático' : 'Iniciar tour automático'}
          onClick={() => set({ autoTour: !autoTour })}
        >
          <Icon name={autoTour ? 'pause' : 'play'} size={16} />
          <span>{autoTour ? 'Pausar' : 'Tour'}</span>
        </button>
        <div className="options" ref={area}>
          <button
            title="Qualidade"
            className="circle"
            aria-label="Qualidade da imagem"
            aria-expanded={options}
            onClick={() => show(!options)}
          >
            <Icon name="settings" size={19} />
          </button>
          {options && (
            <div className="quality">
              <p className="eyebrow">Qualidade</p>
              {(['alta', 'eco'] as const).map((k) => (
                <button
                  key={k}
                  aria-pressed={quality === k}
                  onClick={() => {
                    set({ quality: k })
                    show(false)
                  }}
                >
                  {k === 'alta' ? 'Alta' : 'Eco'}
                  {quality === k && <Icon size={16} name="check" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      {chapter !== 4 && (
        <div className="ends">
          <div className="counter" aria-hidden>
            <strong>0{chapter}</strong>
            <div className="counter-line" />
            <span>04</span>
          </div>
          {expandable && (
            <button
              className="circle fullscreen"
              aria-label={full ? 'Sair da tela cheia' : 'Tela cheia'}
              title={full ? 'Sair da tela cheia' : 'Tela cheia'}
              onClick={fullscreen}
            >
              <Icon name={full ? 'shrink' : 'expand'} />
            </button>
          )}
        </div>
      )}
    </header>
  )
}
