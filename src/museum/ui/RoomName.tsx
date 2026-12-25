import { useLayoutEffect, useRef, useState } from 'react'
import { fitRoomName, LINE, type RoomNameFit } from './fitName'

const APART = 0.25
let pen: CanvasRenderingContext2D | null = null

function fitInto(el: SVGTextElement, text: string, size: number, x: number, y: number, vertical: boolean): RoomNameFit | null {
  const room = el.parentElement?.querySelector<SVGGeometryElement>('.ui-map__zone')
  pen ??= document.createElement('canvas').getContext('2d')
  const ink = pen
  if (!room || !ink || !el.ownerSVGElement) return null
  try {
    const face = getComputedStyle(el)
    ink.font = `${face.fontWeight} 100px ${face.fontFamily}`
    const r = room.getBBox()
    const walls = [...el.ownerSVGElement.querySelectorAll<SVGGeometryElement>('.ui-map__wall')].filter((w) => {
      const b = w.getBBox()
      return b.x < r.x + r.width && b.x + b.width > r.x && b.y < r.y + r.height && b.y + b.height > r.y
    })
    const clear = (along: number, across: number) => {
      const p = vertical ? { x: x + across, y: y - along } : { x: x + along, y: y + across }
      return room.isPointInFill(p) && !walls.some((w) => w.isPointInFill(p))
    }
    const holds = (top: number, bottom: number, width: number) => {
      const steps = Math.max(2, Math.ceil(width / APART))
      for (let i = 0; i <= steps; i++) {
        const along = (i / steps - 0.5) * width
        if (!clear(along, top) || !clear(along, (top + bottom) / 2) || !clear(along, bottom)) return false
      }
      return true
    }
    return fitRoomName(text, size, holds, (line) => ink.measureText(line).width / 100)
  } catch {
    return null
  }
}

export function RoomName({ text, size, x, y, vertical = false, className }: { text: string; size: number; x: number; y: number; vertical?: boolean; className: string }) {
  const ref = useRef<SVGTextElement>(null)
  const [fit, setFit] = useState<(RoomNameFit & { of: string }) | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const f = ref.current && fitInto(ref.current, text, size, x, y, vertical)
      setFit(f ? { ...f, of: text } : null)
    }
    measure()
    document.fonts?.addEventListener('loadingdone', measure)
    return () => document.fonts?.removeEventListener('loadingdone', measure)
  }, [text, size, x, y, vertical])
  const { lines, size: s } = fit?.of === text ? fit : { lines: [text], size }
  return (
    <text ref={ref} className={className} x={x} y={y} dominantBaseline="middle" style={{ fontSize: s }} transform={vertical ? `rotate(-90 ${x} ${y})` : undefined}>
      {lines.length === 1
        ? text
        : lines.map((line, i) => (
            <tspan key={i} x={x} y={y + (i - (lines.length - 1) / 2) * LINE * s}>
              {line}
            </tspan>
          ))}
    </text>
  )
}
