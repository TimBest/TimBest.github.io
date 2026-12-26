import * as React from 'react'

import { ApiError, placesNear, searchPlaces } from './inaturalist'
import type { Place } from './types'

interface Props {
  place: Place | null
  onChange: (place: Place | null) => void
  // Wraps the list of suggestions, so the page decides how it looks.
  List: React.ComponentType<{ children?: React.ReactNode }>
}

const PlacePicker = ({ place, onChange, List }: Props) => {
  const [text, setText] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [found, setFound] = React.useState<Place[] | null>(null)
  const [note, setNote] = React.useState('')
  const latest = React.useRef(0)
  const box = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => setText(place ? place.display_name : ''), [place])

  const look = async (from: () => Promise<Place[]>, none: string) => {
    const me = ++latest.current
    setNote('Looking…')
    setFound(null)
    try {
      const places = await from()
      if (me !== latest.current) return
      setFound(places)
      setNote(places.length ? '' : none)
    } catch (e) {
      if (me === latest.current)
        setNote(e instanceof ApiError ? e.message : 'That search failed.')
    }
  }

  const typing = text.trim() !== (place?.display_name || '')
  React.useEffect(() => {
    if (!open || !typing) return undefined
    latest.current++
    setFound(null)
    setNote('')
    const query = text.trim()
    if (query.length < 2) return undefined
    const timer = setTimeout(
      () =>
        look(
          () => searchPlaces(query),
          'No match. Try a county, state or country.'
        ),
      350
    )
    return () => clearTimeout(timer)
  }, [text, open])

  const locate = () => {
    const me = ++latest.current
    setFound(null)
    setNote('Finding where you are…')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (me !== latest.current) return
        // About 1 km is enough to tell the county.
        const round = (n: number) => Math.round(n * 100) / 100
        look(
          () => placesNear(round(coords.latitude), round(coords.longitude)),
          'No place found there. Type one instead.'
        )
      },
      () => {
        if (me === latest.current)
          setNote("Your browser didn't share a location. Type one instead.")
      },
      { timeout: 10000 }
    )
  }

  const choose = (next: Place | null) => {
    latest.current++
    setOpen(false)
    setFound(null)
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
        setText(place ? place.display_name : '')
      }}
    >
      <input
        placeholder="Location for native status"
        aria-label="Location for native status"
        autoComplete="off"
        value={text}
        onFocus={(e) => {
          setOpen(true)
          e.target.select()
        }}
        onChange={(e) => {
          setOpen(true)
          setText(e.target.value)
        }}
      />
      {open && (
        <List>
          {found?.map((p) => (
            <button type="button" key={p.id} onClick={() => choose(p)}>
              {p.display_name}
            </button>
          ))}
          {note && <p role="status">{note}</p>}
          <button type="button" onClick={locate}>
            Use my current location
          </button>
          {place && (
            <button type="button" onClick={() => choose(null)}>
              Clear location
            </button>
          )}
        </List>
      )}
    </div>
  )
}

export default PlacePicker
