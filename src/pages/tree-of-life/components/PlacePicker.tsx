import * as React from 'react'

import { ApiError, placesNear } from './inaturalist'
import type { FoundPlace, Place } from './types'

export interface FoundPlaces {
  places: FoundPlace[]
  note: string
}
interface Props {
  place: Place | null
  found: FoundPlaces
  onChange: (place: Place | null) => void
  // Wraps the list of suggestions, so the page decides how it looks.
  List: React.ComponentType<{ children?: React.ReactNode }>
}

// Countries, then their states, then their counties, each with the most observed first.
const nest = (places: FoundPlace[]) => {
  const known = new Map(places.map((p) => [p.id, p]))
  const inside = new Map<number, FoundPlace[]>()
  for (const p of places) {
    const outer = (p.ancestor_place_ids || []).filter(
      (id) => id !== p.id && known.has(id)
    )
    const parent = outer.length ? outer[outer.length - 1] : 0
    inside.set(parent, [...(inside.get(parent) || []), p])
  }
  const rows: { place: FoundPlace; depth: number }[] = []
  const add = (parent: number, depth: number) =>
    (inside.get(parent) || [])
      .sort((a, b) => b.count - a.count)
      .forEach((place) => {
        rows.push({ place, depth })
        add(place.id, depth + 1)
      })
  add(0, 0)
  return rows
}
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

const PlacePicker = ({ place, found, onChange, List }: Props) => {
  const [text, setText] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [near, setNear] = React.useState<Set<number> | null>(null)
  const [note, setNote] = React.useState('')
  const latest = React.useRef(0)
  const box = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => setText(place ? place.display_name : ''), [place])

  const rows = React.useMemo(() => nest(found.places), [found.places])
  const typing = text.trim() !== (place?.display_name || '')
  const query = typing ? plain(text.trim()) : ''
  const shown = near
    ? rows.filter((r) => near.has(r.place.id))
    : rows.filter((r) => plain(r.place.display_name).includes(query))
  const empty =
    shown.length || found.note
      ? ''
      : near
        ? 'No observations around here.'
        : 'No observations in a place like that.'

  const locate = () => {
    const me = ++latest.current
    setNear(null)
    setNote('Finding where you are…')
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        // About 1 km is enough to tell the county.
        const round = (n: number) => Math.round(n * 100) / 100
        try {
          const places = await placesNear(
            round(coords.latitude),
            round(coords.longitude)
          )
          if (me !== latest.current) return
          setText(place ? place.display_name : '')
          setNear(new Set(places.map((p) => p.id)))
          setNote('')
        } catch (e) {
          if (me === latest.current)
            setNote(e instanceof ApiError ? e.message : 'That search failed.')
        }
      },
      () => {
        if (me === latest.current)
          setNote("Your browser didn't share a location. Pick one instead.")
      },
      { timeout: 10000 }
    )
  }

  const choose = (next: Place | null) => {
    latest.current++
    setOpen(false)
    setNear(null)
    setNote('')
    setText(next ? next.display_name : '')
    onChange(next)
  }

  return (
    <div
      ref={box}
      onBlur={(e) => {
        if (box.current?.contains(e.relatedTarget as Node)) return
        setOpen(false)
        setNear(null)
        setNote('')
        setText(place ? place.display_name : '')
      }}
    >
      <input
        placeholder="Location"
        aria-label="Location"
        autoComplete="off"
        value={text}
        onFocus={(e) => {
          setOpen(true)
          e.target.select()
        }}
        onChange={(e) => {
          latest.current++
          setNear(null)
          setNote('')
          setOpen(true)
          setText(e.target.value)
        }}
      />
      {open && (
        <List>
          {place && (
            <button type="button" onClick={() => choose(null)}>
              Clear location
            </button>
          )}
          <button type="button" onClick={locate}>
            Use my current location
          </button>
          {[note, found.note, empty].map(
            (s) =>
              s && (
                <p role="status" key={s}>
                  {s}
                </p>
              )
          )}
          {shown.map(({ place: p, depth }) => (
            <button
              type="button"
              key={p.id}
              aria-current={p.id === place?.id || undefined}
              style={
                query || near ? undefined : { paddingLeft: 12 + depth * 16 }
              }
              onClick={() => choose(p)}
            >
              {p.display_name} <i>{p.count.toLocaleString()}</i>
            </button>
          ))}
        </List>
      )}
    </div>
  )
}

export default PlacePicker
