import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { VideoConfig } from '../config/videos'
import { useLang, type Lang } from '../i18n'
import { airy, brush, cutIn, middled, readIn, space } from '../i18n/paint'
import { ensureWallFonts } from '../materials/wallGraphics'
import { filmWords, shownAt, type FilmCard } from './filmWords'

const WIDE = 1920
const HIGH = 540
const FRAME = 1080
const TOP = FRAME / 4

function drawCard(g: CanvasRenderingContext2D, card: FilmCard, lang: Lang) {
  g.clearRect(0, 0, WIDE, HIGH)
  const shade = g.createLinearGradient(0, 0, 0, HIGH)
  shade.addColorStop(0, 'rgba(12,10,8,0)')
  shade.addColorStop(0.5, 'rgba(12,10,8,0.55)')
  shade.addColorStop(1, 'rgba(12,10,8,0)')
  g.fillStyle = shade
  g.fillRect(0, 0, WIDE, HIGH)
  brush(g, lang)
  g.textAlign = 'center'
  g.fillStyle = '#f3ecdf'
  const tall = airy(lang) > 1
  middled(g, card.title, WIDE / 2, FRAME * 0.468 - TOP, FRAME * 0.085, (px) => `400 ${px}px ${cutIn(lang)}`, WIDE * 0.86, FRAME * 0.125)
  if (card.line) {
    const px = FRAME * (tall ? 0.032 : 0.026)
    g.fillStyle = 'rgba(243,236,223,0.75)'
    space(g, FRAME * 0.006)
    middled(g, lang === 'en' ? card.line.toUpperCase() : card.line, WIDE / 2, FRAME * (tall ? 0.578 : 0.56) - TOP, px, (p) => `400 ${p}px ${readIn(lang)}`, WIDE * 0.8, FRAME * 0.06)
    space(g, 0)
  }
  if (card.note) {
    g.fillStyle = 'rgba(243,236,223,0.6)'
    middled(g, card.note, WIDE / 2, FRAME * 0.655 - TOP, FRAME * 0.024, (p) => `400 ${p}px ${readIn(lang)}`, WIDE * 0.8, FRAME * 0.05)
  }
  g.fillStyle = 'rgba(214,190,150,0.55)'
  g.fillRect(WIDE / 2 - FRAME * 0.05, FRAME * 0.39 - TOP, FRAME * 0.1, 1.5)
}

function cardTexture(card: FilmCard, lang: Lang) {
  const c = document.createElement('canvas')
  c.width = WIDE
  c.height = HIGH
  const t = new THREE.CanvasTexture(c)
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
  const geometry = useMemo(() => (curved ? curved(height / 2) : new THREE.PlaneGeometry(width, height / 2)), [curved, width, height])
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
