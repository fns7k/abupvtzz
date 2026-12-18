'use client'
import { useEffect, useRef, useState } from 'react'
import { Preloader } from '@/components/Preloader/Preloader'
import { TopHud } from '@/components/TopHud/TopHud'
import { SceneHotspots } from '@/components/SceneHotspots/SceneHotspots'
import { PieceInspector } from '@/components/PieceInspector/PieceInspector'
import { EditorialOverlay } from '@/components/EditorialOverlay/EditorialOverlay'
import { PhysicsFooter } from '@/components/PhysicsFooter/PhysicsFooter'
import type { Piece } from '@/store/useAppStore'
import type { Visit } from '@/three/Visit'

const basePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/$/, '')

export default function Showroom() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const visit = useRef<Visit | null>(null)
  const [fallback, fail] = useState(false)
  useEffect(() => {
    let disposed = false
    import('@/three/Visit').then(({ Visit }) => {
      if (disposed || !canvas.current) return
      visit.current = new Visit(canvas.current, () => fail(true))
    })
    return () => {
      disposed = true
      visit.current?.dispose()
      visit.current = null
    }
  }, [])
  function travel(p: number) {
    visit.current?.travel(p)
  }
  function inspect(id: Piece | null) {
    visit.current?.inspect(id)
  }
  return (
    <>
      <div id="stage">
        <div
          className="poster"
          aria-hidden
          style={basePath ? { backgroundImage: `url(${basePath}/images/portal.webp)` } : undefined}
        />
        <canvas ref={canvas} className="scene-canvas" aria-label="Showroom tridimensional da Vitazza" />
        <div className="haze" />
      </div>
      <main id="journey" aria-label="Visita à Casa Vitazza" />
      <EditorialOverlay travel={travel} />
      <SceneHotspots inspect={inspect} />
      <PieceInspector
        rotateLight={(degrees) => visit.current?.scene?.rotateLight(degrees)}
        inspect={inspect}
        zoom={(factor) => visit.current?.scene?.zoom(factor)}
      />
      <PhysicsFooter onModalChange={(open) => visit.current?.modal(open)} />
      <TopHud travel={travel} />
      {fallback && (
        <div className="no-webgl">Visita em imagens · Ative o WebGL 2 para girar as peças.</div>
      )}
      <div id="loopVeil" />
      <Preloader />
    </>
  )
}
