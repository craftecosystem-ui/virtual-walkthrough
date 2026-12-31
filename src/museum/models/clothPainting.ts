/**
 * The painting of printed cloth, carved blocks and design sheets on canvases, without three.js and without the page: a worker does it
 * (materials/paintings.worker.ts), and where there is none the page itself. The textures: textures.ts, amenityTextures.ts,
 * printStudio.tsx, exhibits/ImpressionSwatch.tsx.
 */
import type { MotifId } from '../config/exhibits'
import { drawMotif, hashString, MOTIF_IDS, mulberry32, paintCottonGround } from '../exhibits/motifPaint'
import { newCanvas } from '../materials/newCanvas'

function canvas(w: number, h: number) {
  const cv = newCanvas(w, h)
  return { cv, ctx: cv.getContext('2d')! }
}

export interface PrintedClothOpts {
  motif: MotifId
  ink: string
  /** Cloth length along u (m). */
  length: number
  /** Arc-length segments of the sweep profile along v: [hangFront, top, hangBack] (m). */
  sections: [number, number, number]
  /** Fraction of the length already printed (0..1). */
  printed: number
  /** Repeat cell (m). */
  cell?: number
}

export function clothSize(o: PrintedClothOpts): [number, number] {
  const total = o.sections[0] + o.sections[1] + o.sections[2]
  return [2048, Math.max(256, Math.min(640, Math.round((2048 * total) / o.length / 4) * 4))]
}

export function paintCloth(o: PrintedClothOpts, key: string): HTMLCanvasElement[] {
  const total = o.sections[0] + o.sections[1] + o.sections[2]
  const [W, H] = clothSize(o)
  const pxX = W / o.length
  const pxY = H / total
  const { cv, ctx } = canvas(W, H)
  const r = mulberry32(hashString(key))
  paintCottonGround(ctx, W, H, '#efe7d6', r, { threadPx: 1.1, unevenness: 0.6, noise: 5 })

  // canvas y=0 is v=1 (flipY) → the back hang is at the top of the canvas
  const topY0 = o.sections[2] * pxY
  const topY1 = topY0 + o.sections[1] * pxY
  const cellM = o.cell ?? 0.115
  const cx = cellM * pxX
  const cy = cellM * pxY
  const x0 = 0.1 * pxX
  const xEnd = x0 + (W - x0) * o.printed
  const rows = Math.floor((topY1 - topY0 - cy * 0.8) / cy)
  const yStart = topY0 + (topY1 - topY0 - rows * cy) / 2 + cy / 2
  const cols = Math.ceil((xEnd - x0) / cx)
  const size = Math.min(cx, cy) * 0.9
  for (let c = 0; c < cols; c++) {
    const isEdge = c >= cols - 1
    const drop = c % 2 ? 0.5 : 0
    for (let rr = 0; rr < rows - (drop ? 1 : 0); rr++) {
      // the working edge: the printer is part-way down this column
      if (isEdge && rr > rows * 0.55) continue
      const x = x0 + c * cx + cx / 2 + (r() - 0.5) * 1.5
      const y = yStart + (rr + drop) * cy + (r() - 0.5) * 1.5
      drawMotif(ctx, o.motif, x, y, size, o.ink, {
        layer: 'all',
        rotation: (r() - 0.5) * 0.015,
        alpha: 0.78 + r() * 0.18,
        composite: 'multiply',
        rng: r,
        voids: 0.35,
        mottle: 0.45,
        grain: 0.35,
        bleed: 0.5,
      })
    }
  }
  // selvedge border lines in the printed zone
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = o.ink
  for (const yy of [topY0 + cy * 0.18, topY1 - cy * 0.18]) {
    for (let x = x0; x < xEnd - cx * 0.5; x += 3) {
      ctx.globalAlpha = 0.65 + r() * 0.3
      ctx.fillRect(x, yy - 1.6 + (r() - 0.5) * 0.6, 3.2, 3.2)
    }
  }
  ctx.restore()
  // chalk registration line ahead of the working edge
  ctx.save()
  ctx.strokeStyle = 'rgba(120,110,95,0.35)'
  ctx.setLineDash([6, 5])
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(xEnd + cx * 0.6, topY0 + 6)
  ctx.lineTo(xEnd + cx * 0.6, topY1 - 6)
  ctx.stroke()
  ctx.restore()
  return [cv]
}

export const BLOCK_ATLAS = { cols: 4, rows: 2, plainCell: 7 }
/** Pixels of a cell. */
export const BLOCK_CELL = 256

function woodBase(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: () => number, tone: string) {
  ctx.fillStyle = tone
  ctx.fillRect(x, y, w, h)
  for (let i = 0; i < 26; i++) {
    const x0 = x + r() * w
    ctx.strokeStyle = r() < 0.6 ? `rgba(45,25,12,${0.1 + r() * 0.2})` : `rgba(200,150,100,${0.06 + r() * 0.1})`
    ctx.lineWidth = 0.6 + r() * 1.6
    ctx.beginPath()
    for (let yy = 0; yy <= h; yy += 6) {
      const xx = x0 + Math.sin((yy + i * 13) * 0.03) * 3
      if (yy === 0) ctx.moveTo(xx, y + yy)
      else ctx.lineTo(xx, y + yy)
    }
    ctx.stroke()
  }
}

/** Colour, height. */
export function paintBlocks(): HTMLCanvasElement[] {
  const C = BLOCK_CELL
  const { cols, rows } = BLOCK_ATLAS
  const { cv, ctx } = canvas(C * cols, C * rows)
  const { cv: bcv, ctx: bctx } = canvas(C * cols, C * rows)
  const r = mulberry32(77)
  const inks = ['#2c3f6b', '#7c2419', '#3a2a22', '#8a5a1c', '#1f2d52', '#6b2a1e', '#2d2a28']
  bctx.fillStyle = '#000'
  bctx.fillRect(0, 0, bcv.width, bcv.height)
  for (let i = 0; i < cols * rows; i++) {
    const x = (i % cols) * C
    const y = Math.floor(i / cols) * C
    woodBase(ctx, x, y, C, C, r, i === BLOCK_ATLAS.plainCell ? '#9a6a42' : '#5e3e26')
    if (i === BLOCK_ATLAS.plainCell) {
      bctx.fillStyle = '#fff'
      bctx.fillRect(x, y, C, C)
      continue
    }
    const motif = MOTIF_IDS[i % MOTIF_IDS.length]
    // relief tops: lighter wood, then ink stain
    drawMotif(ctx, motif, x + C / 2, y + C / 2, C * 0.84, '#a77a52', { layer: 'all' })
    drawMotif(ctx, motif, x + C / 2, y + C / 2, C * 0.84, inks[i % inks.length], {
      layer: 'all',
      alpha: 0.78,
      rng: r,
      mottle: 0.8,
      voids: 0.4,
      composite: 'source-over',
    })
    // bump: relief raised (white) on a low floor
    bctx.fillStyle = '#222'
    bctx.fillRect(x, y, C, C)
    drawMotif(bctx, motif, x + C / 2, y + C / 2, C * 0.84, '#ffffff', { layer: 'all' })
    // uncut rim
    bctx.strokeStyle = '#fff'
    bctx.lineWidth = 14
    bctx.strokeRect(x + 7, y + 7, C - 14, C - 14)
    ctx.strokeStyle = 'rgba(160,112,70,0.9)'
    ctx.lineWidth = 12
    ctx.strokeRect(x + 6, y + 6, C - 12, C - 12)
  }
  return [cv, bcv]
}

export const CARVE_PX = 512
/** Colour, height. */
export function paintCarving(motif: MotifId, key: string): HTMLCanvasElement[] {
  const S = CARVE_PX
  const { cv, ctx } = canvas(S, S)
  const { cv: bcv, ctx: bctx } = canvas(S, S)
  const r = mulberry32(hashString(key))
  woodBase(ctx, 0, 0, S, S, r, '#b88a5c')
  bctx.fillStyle = '#fff'
  bctx.fillRect(0, 0, S, S)
  // right half carved: floor cut away around the relief (darker, rough)
  ctx.save()
  ctx.beginPath()
  ctx.rect(S * 0.52, 0, S * 0.48, S)
  ctx.clip()
  ctx.fillStyle = 'rgba(92,60,36,0.85)'
  ctx.fillRect(0, 0, S, S)
  drawMotif(ctx, motif, S / 2, S / 2, S * 0.82, '#c09062', { layer: 'all' })
  ctx.restore()
  bctx.save()
  bctx.beginPath()
  bctx.rect(S * 0.52, 0, S * 0.48, S)
  bctx.clip()
  bctx.fillStyle = '#333'
  bctx.fillRect(0, 0, S, S)
  drawMotif(bctx, motif, S / 2, S / 2, S * 0.82, '#fff', { layer: 'all' })
  bctx.restore()
  // pencil tracing over the whole face
  drawMotif(ctx, motif, S / 2, S / 2, S * 0.82, 'rgba(40,36,34,0.85)', { layer: 'outline' })
  ctx.strokeStyle = 'rgba(40,36,34,0.5)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(S * 0.06, S * 0.06, S * 0.88, S * 0.88)
  return [cv, bcv]
}

export const SHEET_PX: [number, number] = [512, 384]
export function paintSheet(motif: MotifId): HTMLCanvasElement[] {
  const [W, H] = SHEET_PX
  const { cv, ctx } = canvas(W, H)
  ctx.fillStyle = '#f3ecdc'
  ctx.fillRect(0, 0, W, H)
  const r = mulberry32(5)
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(120,100,70,${r() * 0.05})`
    ctx.fillRect(r() * W, r() * H, 2, 2)
  }
  drawMotif(ctx, motif, W * 0.3, H / 2, H * 0.7, 'rgba(50,46,44,0.8)', { layer: 'outline' })
  drawMotif(ctx, motif, W * 0.74, H / 2, H * 0.42, 'rgba(50,46,44,0.55)', { layer: 'all' })
  ctx.strokeStyle = 'rgba(60,56,52,0.35)'
  ctx.beginPath()
  ctx.moveTo(W * 0.3, 12)
  ctx.lineTo(W * 0.3, H - 12)
  ctx.moveTo(12, H / 2)
  ctx.lineTo(W * 0.56, H / 2)
  ctx.stroke()
  return [cv]
}

/** `a`: width to height. */
export const swatchSize = (a: number): [number, number] => [768, Math.round(768 / a)]
export function paintSwatch(motif: MotifId, inkColor: string, a: number, key: string): HTMLCanvasElement[] {
  const [W, H] = swatchSize(a)
  const { cv, ctx } = canvas(W, H)
  const rng = mulberry32(hashString(key))
  paintCottonGround(ctx, W, H, '#efe6d3', rng, { threadPx: 1.8, unevenness: 0.8, noise: 6 })

  // a short run of impressions: a practice strip, with one faint "second pull" at the end
  const cell = Math.min(W / 3.2, H / 2.2)
  const cols = Math.max(1, Math.floor((W - cell * 0.2) / cell))
  const rows = Math.max(1, Math.floor((H - cell * 0.2) / cell))
  const ox = (W - cols * cell) / 2 + cell / 2
  const oy = (H - rows * cell) / 2 + cell / 2
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const last = r === rows - 1 && c === cols - 1 && cols * rows > 2
      drawMotif(ctx, motif, ox + c * cell + (rng() - 0.5) * 3, oy + r * cell + (rng() - 0.5) * 3, cell * 0.88, inkColor, {
        layer: 'all',
        rotation: (rng() - 0.5) * 0.02,
        alpha: last ? 0.42 : 0.82 + rng() * 0.15,
        composite: 'multiply',
        rng,
        voids: last ? 1 : 0.5,
        mottle: last ? 0.9 : 0.5,
        grain: 0.6,
        bleed: 0.8,
      })
    }
  }

  // ragged, slightly frayed edges (alpha)
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  const nibble = (x: number, y: number, horizontal: boolean) => {
    const depth = 1 + rng() * 5
    if (horizontal) ctx.fillRect(x, y, 1 + rng() * 5, depth * (y === 0 ? 1 : -1))
    else ctx.fillRect(x, y, depth * (x === 0 ? 1 : -1), 1 + rng() * 5)
  }
  for (let x = 0; x < W; x += 2 + rng() * 5) {
    nibble(x, 0, true)
    nibble(x, H, true)
  }
  for (let y = 0; y < H; y += 2 + rng() * 5) {
    nibble(0, y, false)
    nibble(W, y, false)
  }
  ctx.globalCompositeOperation = 'source-over'
  return [cv]
}

/** The cotton under the works on the drying line and the banner. */
export function paintGround(W: number, H: number, key: string): HTMLCanvasElement[] {
  const { cv, ctx } = canvas(W, H)
  paintCottonGround(ctx, W, H, '#ece3d2', mulberry32(hashString(key)), { threadPx: 1.4 })
  return [cv]
}

/** The cloth of the print studio's table before a visitor prints; its words are added by the page, which has the letters. */
export function paintDemo(W: number, H: number): HTMLCanvasElement[] {
  const { cv, ctx } = canvas(W, H)
  const r = mulberry32(hashString('studio-demo'))
  paintCottonGround(ctx, cv.width, cv.height, '#ece2cc', r, { threadPx: 1, unevenness: 0.6, noise: 4 })
  // a few trial impressions in one corner, the rest of the cloth left for the visitor
  const s = 64
  const pts: [number, number][] = [
    [70, 70],
    [138, 70],
    [206, 70],
    [104, 138],
    [172, 138],
    [70, 206],
  ]
  for (const [x, y] of pts)
    drawMotif(ctx, 'rosette', x, y, s, '#27406b', { composite: 'multiply', alpha: 0.82 + r() * 0.12, rng: r, voids: 0.4, mottle: 0.45, grain: 0.3, bleed: 0.4, rotation: (r() - 0.5) * 0.02 })
  return [cv]
}

/** [motif, ink, ground] per atlas cell — placeholder colourways only. */
export const PRINT_CELLS: [MotifId, string, string][] = [
  ['rosette', '#8a3b2b', '#efe6d3'],
  ['teardrop', '#2c3f6b', '#ece4d2'],
  ['star-lattice', '#b7862f', '#f1ead9'],
  ['leaf-trail', '#3b5a3a', '#eee6d5'],
  ['diamond', '#2a2522', '#e9dfca'],
  ['rosette', '#f0e6d2', '#2f3d63'], // discharge-style: pale print on indigo ground
  ['teardrop', '#7c2419', '#e7c9a0'],
  ['star-lattice', '#efe4cf', '#8a3b2b'],
]
export const ATLAS_COLS = 4
export const ATLAS_ROWS = 2
/** Pixels of a cell. */
export const ATLAS_CELL = 256

export function paintPrints(): HTMLCanvasElement[] {
  const C = ATLAS_CELL
  const { cv, ctx } = canvas(C * ATLAS_COLS, C * ATLAS_ROWS)
  PRINT_CELLS.forEach(([motif, ink, ground], i) => {
    const cx = (i % ATLAS_COLS) * C
    const cy = Math.floor(i / ATLAS_COLS) * C
    const r = mulberry32(hashString(`atlas-${i}`))
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx, cy, C, C)
    ctx.clip()
    ctx.translate(cx, cy)
    paintCottonGround(ctx, C, C, ground, r, { threadPx: 1.2, unevenness: 0.5, noise: 4 })
    const cell = C / 4
    for (let yy = -1; yy < 4; yy++)
      for (let xx = 0; xx < 4; xx++) {
        const drop = xx % 2 ? cell / 2 : 0
        drawMotif(ctx, motif, xx * cell + cell / 2, yy * cell + cell / 2 + drop, cell * 0.8, ink, {
          composite: 'source-over',
          rng: r,
          alpha: 0.85,
          voids: 0.25,
          mottle: 0.3,
        })
      }
    // border stripes along two edges (the selvedge of a folded length)
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.85
    ctx.fillRect(0, C - 14, C, 6)
    ctx.fillRect(0, C - 5, C, 2)
    ctx.restore()
  })
  return [cv]
}

export const BOOK_PX: [number, number] = [1024, 640]
export function paintBook(seed: number): HTMLCanvasElement[] {
  const [W, H] = BOOK_PX
  const { cv, ctx } = canvas(W, H)
  const r = mulberry32(seed * 7919)
  ctx.fillStyle = '#efe6d2'
  ctx.fillRect(0, 0, W, H)
  // paper tone + gutter shadow
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(120,95,60,${r() * 0.04})`
    ctx.fillRect(r() * W, r() * H, 2, 2)
  }
  const gut = ctx.createLinearGradient(W / 2 - 60, 0, W / 2 + 60, 0)
  gut.addColorStop(0, 'rgba(60,40,20,0)')
  gut.addColorStop(0.5, 'rgba(60,40,20,0.28)')
  gut.addColorStop(1, 'rgba(60,40,20,0)')
  ctx.fillStyle = gut
  ctx.fillRect(W / 2 - 60, 0, 120, H)
  // swatches pinned on each page: 2 × 3 per page
  const sw = 150
  const sh = 118
  let n = seed
  for (const page of [0, 1]) {
    const px = page * (W / 2) + 58
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 2; col++) {
        const [motif, ink, ground] = PRINT_CELLS[n++ % PRINT_CELLS.length]
        const x = px + col * (sw + 48) + (r() - 0.5) * 6
        const y = 60 + row * (sh + 52) + (r() - 0.5) * 6
        ctx.save()
        ctx.translate(x + sw / 2, y + sh / 2)
        ctx.rotate((r() - 0.5) * 0.04)
        ctx.shadowColor = 'rgba(40,30,20,0.35)'
        ctx.shadowBlur = 6
        ctx.shadowOffsetY = 2
        ctx.fillStyle = ground
        ctx.fillRect(-sw / 2, -sh / 2, sw, sh)
        ctx.shadowColor = 'transparent'
        ctx.beginPath()
        ctx.rect(-sw / 2, -sh / 2, sw, sh)
        ctx.clip()
        for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) drawMotif(ctx, motif, xx * 56, yy * 56, 48, ink, { rng: r, alpha: 0.85, voids: 0.2, mottle: 0.25 })
        ctx.restore()
        // pencil reference line under each swatch (illegible scribble, no text)
        ctx.strokeStyle = 'rgba(70,60,50,0.4)'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(x + 8, y + sh + 16)
        for (let k = 0; k < 8; k++) ctx.lineTo(x + 14 + k * 9, y + sh + 16 + (k % 2 ? -2 : 2))
        ctx.stroke()
      }
  }
  return [cv]
}
