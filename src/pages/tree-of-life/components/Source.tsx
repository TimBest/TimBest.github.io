import * as React from 'react'
import styled from 'styled-components'

import PlacePicker, { type FoundPlaces } from './PlacePicker'
import { CARD, FONT, INK, PHONE, WASH } from './theme'
import type { Place } from './types'
import { Hidden, Input, MainButton } from './ui'

const Holder = styled.div`
  position: relative;

  @media (max-width: ${PHONE}px) {
    position: static;
  }
`
const Opener = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 40px;
  padding: 0 2px;
  font: inherit;
  color: ${INK};
  background: none;
  border: 0;
  border-bottom: 1.5px solid ${INK};
  cursor: pointer;

  &:hover,
  &[aria-expanded='true'] {
    background: ${WASH};
  }
  > span:not(:first-child) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  svg {
    flex: none;
    width: 11px;
    margin-left: auto;
  }
  &[aria-expanded='true'] svg {
    transform: scaleY(-1);
  }
`
const Popover = styled.div`
  position: absolute;
  z-index: 2;
  top: calc(100% + 10px);
  right: 0;
  display: flex;
  flex-direction: column;
  width: 350px;
  max-height: min(600px, calc(100vh - 130px));
  max-height: min(600px, calc(100dvh - 130px));
  padding: 16px 18px 18px;
  background: ${CARD};
  border: 1px solid ${INK};
  border-radius: 3px;
  outline: none;

  h2 {
    margin: 0;
    font: 600 20px/1.2 ${FONT};
  }
  h2:not(:first-child) {
    margin-top: 20px;
  }
  form input {
    flex: 1;
  }
  form {
    display: flex;
    gap: 10px;
  }
  @media (max-width: ${PHONE}px) {
    top: 56px;
    left: 12px;
    right: 12px;
    width: auto;
  }
`

interface Props {
  user: string
  place: Place | null
  places: FoundPlaces
  open: boolean
  setOpen: (open: boolean) => void
  onUser: (user: string) => void
  onPlace: (place: Place | null) => void
}

// Whose finds the tree shows, and from where.
const Source = ({
  user,
  place,
  places,
  open,
  setOpen,
  onUser,
  onPlace,
}: Props) => {
  const [name, setName] = React.useState(user)
  const box = React.useRef<HTMLDivElement>(null)
  const opener = React.useRef<HTMLButtonElement>(null)
  const popover = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    if (!open) return undefined
    setName(user)
    popover.current?.focus()
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => document.removeEventListener('pointerdown', outside, true)
  }, [open])

  const close = () => {
    setOpen(false)
    opener.current?.focus()
  }
  const where = place ? place.display_name : 'Everywhere'

  return (
    <Holder
      ref={box}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation() // leaves the details open
        close()
      }}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null
        if (to && !box.current?.contains(to)) setOpen(false)
      }}
    >
      <Opener
        ref={opener}
        type="button"
        title={`${user} · ${where}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Hidden>Choose user and location: </Hidden>
        <span>
          {user} · {where}
        </span>
        <svg viewBox="0 0 12 8" aria-hidden="true">
          <path d="M1 1.5l5 5 5-5" fill="none" stroke={INK} strokeWidth="1.8" />
        </svg>
      </Opener>
      {open && (
        <Popover
          ref={popover}
          role="dialog"
          aria-label="Choose user and location"
          tabIndex={-1}
        >
          <h2>Whose tree</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!name.trim()) return
              close()
              onUser(name.trim())
            }}
          >
            <Input
              placeholder="iNaturalist username"
              aria-label="iNaturalist username"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <MainButton type="submit">Grow</MainButton>
          </form>
          <h2>Found where</h2>
          <PlacePicker
            place={place}
            found={places}
            onChange={(next) => {
              close()
              onPlace(next)
            }}
          />
        </Popover>
      )}
    </Holder>
  )
}

export default Source
