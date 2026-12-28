import * as React from 'react'
import styled from 'styled-components'

import { ApiError, placesNear } from './inaturalist'
import { RULE, SOFT_INK } from './theme'
import type { FoundPlace, Place } from './types'
import { Input, Row } from './ui'

export interface FoundPlaces {
  places: FoundPlace[]
  note: string
}
interface Props {
  place: Place | null
  found: FoundPlaces
  onChange: (place: Place | null) => void
}

const Picker = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 0;
`
const List = styled.div`
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  margin-top: 8px;
  border: 1px solid ${RULE};

  p {
    margin: 0;
    padding: 9px 12px;
    font-size: 15px;
    color: ${SOFT_INK};
    border-top: 1px solid ${RULE};
  }
  ${Row} span {
    flex: 1;
  }
`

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

const PlacePicker = ({ place, found, onChange }: Props) => {
  const [text, setText] = React.useState('')
  const [near, setNear] = React.useState<Set<number> | null>(null)
  const [note, setNote] = React.useState('')
  const latest = React.useRef(0)

  // Closing the picker drops a search for the current location.
  React.useEffect(
    () => () => {
      latest.current++
    },
    []
  )

  const rows = React.useMemo(() => nest(found.places), [found.places])
  const query = plain(text.trim())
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
          setText('')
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

  return (
    <Picker>
      <Input
        type="search"
        placeholder="Find a location"
        aria-label="Find a location"
        autoComplete="off"
        value={text}
        onChange={(e) => {
          latest.current++
          setNear(null)
          setNote('')
          setText(e.target.value)
        }}
      />
      <List>
        <Row
          type="button"
          aria-current={!place || undefined}
          onClick={() => onChange(null)}
        >
          Everywhere
        </Row>
        <Row type="button" onClick={locate}>
          Use my current location
        </Row>
        {[note, found.note, empty].map(
          (s) =>
            s && (
              <p role="status" key={s}>
                {s}
              </p>
            )
        )}
        {shown.map(({ place: p, depth }) => (
          <Row
            type="button"
            key={p.id}
            aria-current={p.id === place?.id || undefined}
            style={query || near ? undefined : { paddingLeft: 12 + depth * 16 }}
            onClick={() => onChange(p)}
          >
            <span>{p.display_name}</span> <i>{p.count.toLocaleString()}</i>
          </Row>
        ))}
      </List>
    </Picker>
  )
}

export default PlacePicker
