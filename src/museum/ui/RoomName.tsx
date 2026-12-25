import { useLayoutEffect, useState, type RefObject } from 'react'
import type { Lang } from '../i18n'
import { lettered, LINE, placeNames, waysToBreak, type Name, type Place } from './placeNames'
import { planGround, roomNames } from './planRooms'

let pen: CanvasRenderingContext2D | null = null

/** `letters`: the curators' size of the names (Sutradhar, map.letters); the names are placed as large as they are drawn. */
export function useRoomNames(svg: RefObject<SVGSVGElement | null>, lang: Lang, shown: boolean, letters: number) {
  const now = roomNames(lang)
  const [names, setNames] = useState<Name[]>(now)
  if (now.some((n, i) => n.text !== names[i]?.text)) setNames(now)
  const [places, setPlaces] = useState<Map<string, Place>>(() => new Map())
  useLayoutEffect(() => {
    if (!shown) return
    let before = ''
    const place = () => {
      const plan = svg.current
      pen ??= document.createElement('canvas').getContext('2d')
      const ink = pen
      if (!plan || !ink) return
      const width = (line: string, name: Name) => {
        const el = plan.querySelector(`[data-room="${name.room}"]`)
        if (el) {
          const face = getComputedStyle(el)
          ink.font = `${face.fontWeight} 100px ${face.fontFamily}`
        }
        return ink.measureText(line).width / 100
      }
      // fonts arrive one by one, and most of them change no name
      const widths = names.flatMap((n) => waysToBreak(n.text).flat().map((line) => width(line, n))).join()
      if (widths === before) return
      before = widths
      setPlaces(new Map(placeNames(planGround(), lettered(names, letters), width).map((p) => [p.room, p])))
    }
    place()
    document.fonts?.addEventListener('loadingdone', place)
    return () => document.fonts?.removeEventListener('loadingdone', place)
  }, [svg, names, shown, letters])
  return { names, places }
}

export function RoomName({ name, place, letters, className }: { name: Name; place?: Place; letters: number; className: string }) {
  const p = place && place.lines.join(' ') === name.text ? place : { lines: [name.text], size: name.size * letters, x: name.at[0], y: name.at[1], vertical: !!name.vertical, lead: undefined }
  if (name.letter)
    return (
      <>
        <text data-room={name.room} className="ui-map__label" x={p.x} y={p.y + name.letter.word} style={{ fontSize: p.size }}>
          {name.text}
        </text>
        <text className="ui-map__label ui-map__label--big" x={p.x} y={p.y + name.letter.base}>
          {name.letter.text}
        </text>
      </>
    )
  return (
    <>
      {p.lead && (
        <>
          <path className="ui-map__lead" d={`M${p.lead[0]} ${p.lead[1]} L${p.lead[2]} ${p.lead[3]}`} />
          <circle className="ui-map__lead-end" cx={p.lead[2]} cy={p.lead[3]} r={name.size * 0.16} />
        </>
      )}
      <text data-room={name.room} className={className} x={p.x} y={p.y} dominantBaseline="middle" style={{ fontSize: p.size }} transform={p.vertical ? `rotate(-90 ${p.x} ${p.y})` : undefined}>
        {p.lines.length === 1
          ? name.text
          : p.lines.map((line, i) => (
              <tspan key={i} x={p.x} y={p.y + (i - (p.lines.length - 1) / 2) * LINE * p.size}>
                {line}
              </tspan>
            ))}
      </text>
    </>
  )
}
