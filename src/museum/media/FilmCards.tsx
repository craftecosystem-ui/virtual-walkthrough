import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { VideoConfig } from '../config/videos'
import { useLang, type Lang } from '../i18n'
import { airy, brush, cutIn, middled, readIn, space } from '../i18n/paint'
import { ensureWallFonts } from '../materials/wallGraphics'
import { filmWords, shownAt, type FilmCard } from './filmWords'

const WIDE = 1920
const FRAME = 1080
const SHARE = 0.78
const HIGH = FRAME * SHARE
const TOP = (FRAME - HIGH) / 2

const CALM = [0.375, 0.775] as const

const TONES = {
  light: { ink: '#1a2142', small: '#1a2142', rule: 'rgba(26,33,66,0.5)', cloth: 'rgba(222,213,195,0.94)', swell: 1 },
  dark: { ink: '#f3ecdf', small: 'rgba(243,236,223,0.92)', rule: 'rgba(214,190,150,0.55)', cloth: 'rgba(11,17,36,0.9)', swell: 0 },
} as const

function soften(g: CanvasRenderingContext2D, cloth: string, wide: number, printed: number) {
  const foot = Math.min(CALM[1], printed)
  if (foot <= CALM[0]) return
  const away = WIDE * 2
  g.save()
  g.shadowColor = cloth
  g.shadowBlur = FRAME * 0.08
  g.shadowOffsetX = away
  g.fillStyle = '#000'
  g.fillRect((WIDE - wide) / 2 - away, FRAME * CALM[0] - TOP, wide, FRAME * (foot - CALM[0]))
  g.restore()
}

function drawCard(g: CanvasRenderingContext2D, card: FilmCard, lang: Lang) {
  const tone = TONES[card.ground]
  g.clearRect(0, 0, WIDE, HIGH)
  brush(g, lang)
  g.textAlign = 'center'
  const tall = airy(lang) > 1
  const lines = [
    { text: card.title, y: 0.468, px: 0.085, font: (px: number) => `500 ${px}px ${cutIn(lang)}`, wide: 0.86, high: 0.125, apart: 0, swell: tall ? 0.018 : 0.008, color: tone.ink },
    { text: lang === 'en' ? card.line.toUpperCase() : card.line, y: tall ? 0.585 : 0.575, px: airy(lang) > 1.5 ? 0.052 : tall ? 0.043 : 0.035, font: (px: number) => `500 ${px}px ${readIn(lang)}`, wide: 0.88, high: 0.075, apart: 0.006, swell: tall ? 0.045 : 0.025, color: tone.small },
    { text: card.note ?? '', y: 0.672, px: airy(lang) > 1.5 ? 0.048 : tall ? 0.039 : 0.034, font: (px: number) => `500 ${px}px ${readIn(lang)}`, wide: 0.88, high: 0.07, apart: 0, swell: tall ? 0.045 : 0.025, color: tone.small },
  ].filter((l) => l.text)
  const widest = Math.max(0, ...lines.filter((l) => l.y - l.px / 2 < card.printed).map((l) => {
    g.font = l.font(FRAME * l.px)
    space(g, FRAME * l.apart)
    return Math.min(g.measureText(l.text).width, WIDE * l.wide)
  }))
  space(g, 0)
  soften(g, tone.cloth, widest + FRAME * 0.24, card.printed)
  for (const l of lines) {
    g.fillStyle = l.color
    space(g, FRAME * l.apart)
    middled(g, l.text, WIDE / 2, FRAME * l.y - TOP, FRAME * l.px, l.font, WIDE * l.wide, FRAME * l.high)
    if (tone.swell) {
      const box = g.measureText(l.text)
      g.strokeStyle = l.color
      g.lineJoin = 'round'
      g.lineWidth = FRAME * l.px * l.swell
      g.strokeText(l.text, WIDE / 2, FRAME * l.y - TOP + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2)
    }
  }
  space(g, 0)
  g.fillStyle = tone.rule
  g.fillRect(WIDE / 2 - FRAME * 0.05, FRAME * 0.39 - TOP, FRAME * 0.1, 1.5)
}

function cardTexture(card: FilmCard, lang: Lang) {
  const c = document.createElement('canvas')
  c.width = WIDE
  c.height = HIGH
  const t = new THREE.CanvasTexture(c)
  t.name = 'film-words'
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  const g = c.getContext('2d')
  const draw = () => {
    if (!g) return
    drawCard(g, card, lang)
    t.needsUpdate = true
  }
  draw()
  void ensureWallFonts(lang).then(draw)
  return t
}

interface Props {
  config: VideoConfig
  film: HTMLVideoElement | null
  playing: boolean
  brightness: number
  width: number
  height: number
  z: number
  curved: ((height: number) => THREE.BufferGeometry) | null
}

export function FilmCards({ config, film, playing, brightness, width, height, z, curved }: Props) {
  const lang = useLang()
  const words = useMemo(() => filmWords(config, lang), [config, lang])
  const maps = useMemo(() => words?.cards.map((c) => cardTexture(c, lang)) ?? null, [words, lang])
  useEffect(() => () => maps?.forEach((t) => t.dispose()), [maps])
  const material = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), [])
  useEffect(() => () => material.dispose(), [material])
  const geometry = useMemo(() => (curved ? curved(height * SHARE) : new THREE.PlaneGeometry(width, height * SHARE)), [curved, width, height])
  useEffect(() => () => geometry.dispose(), [geometry])
  const mesh = useRef<THREE.Mesh>(null)
  useEffect(() => {
    material.map = maps?.[0] ?? null
    material.color.setScalar(brightness)
    material.needsUpdate = true
  }, [material, maps, brightness])
  useFrame(() => {
    if (!mesh.current || !words || !maps) return
    const t = playing && film ? film.currentTime : words.still
    const at = words.spans.map((s) => shownAt(s, t))
    const n = at[1] > at[0] ? 1 : 0
    mesh.current.visible = at[n] > 0.002
    if (material.map !== maps[n]) material.map = maps[n]
    material.opacity = at[n]
  })
  if (!words) return null
  return <mesh ref={mesh} geometry={geometry} material={material} position={[0, 0, curved ? 0 : z]} renderOrder={1} raycast={() => null} />
}
