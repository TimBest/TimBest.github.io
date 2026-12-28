import * as React from 'react'
import styled, { css, keyframes } from 'styled-components'

import { cap, label, photoUrl, shortLabel } from './labels'
import { ACCENT, CARD, FONT, INK, PHONE, RULE, SOFT_INK, WASH } from './theme'
import { formatAge, periodOf } from './time'
import { MAJOR } from './tree'
import type { Place, Status, StatusKind, TreeNode } from './types'
import { Button, Dot, Hidden } from './ui'
import { FLAGS } from './view'

const INAT = 'https://www.inaturalist.org'
const TOP = 6 // species shown for a group

const arrive = keyframes`
  from { opacity: 0; transform: translateX(12px); }
`
const rise = keyframes`
  from { transform: translateY(100%); }
`
const Card = styled.aside<{ $color: string }>`
  position: absolute;
  top: 14px;
  right: 116px; /* clear of the time axis */
  display: flex;
  flex-direction: column;
  width: 330px;
  max-height: calc(100% - 28px);
  overflow: hidden;
  background: ${CARD};
  border: 1px solid ${RULE};
  border-top: 4px solid ${({ $color }) => $color};
  border-radius: 3px;
  outline: none;
  pointer-events: auto;
  animation: ${arrive} 0.22s ease-out;

  h2 {
    margin: 0;
    text-wrap: balance;
    font: 600 31px/1.05 ${FONT};
    overflow-wrap: anywhere;
  }
  h3 {
    margin: 20px 0 8px;
    padding-top: 10px;
    font: 600 18px/1.2 ${FONT};
    border-top: 1px solid ${RULE};
  }
  a {
    color: ${ACCENT};
    text-underline-offset: 3px;
  }
  a:hover {
    color: ${INK};
  }
  @media (max-width: ${PHONE}px) {
    position: fixed;
    inset: auto 0 0;
    width: auto;
    max-height: none;
    border-width: 4px 0 0;
    border-radius: 0;
    box-shadow: 0 -1px 0 ${RULE};
    transition: height 0.25s ease-out;
    animation: ${rise} 0.25s ease-out;

    h2 {
      font-size: 27px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
    transition: none;
  }
`
const Scroller = styled.div`
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;

  @media (max-width: ${PHONE}px) {
    padding-bottom: calc(16px + env(safe-area-inset-bottom));
  }
`
const Photo = styled.img`
  display: block;
  width: 100%;
  height: 230px;
  object-fit: cover;
  background: ${WASH};
`
const Close = styled(Button)`
  position: absolute;
  z-index: 1;
  top: 10px;
  right: 10px;
  width: 36px;
  height: 36px;
  padding: 0;

  svg {
    display: block;
    width: 14px;
    margin: auto;
  }
  @media (max-width: ${PHONE}px) {
    width: 40px;
    height: 40px;
  }
`
const Head = styled.div<{ $clear: boolean }>`
  padding: 14px 18px 0;

  ${({ $clear }) =>
    $clear &&
    css`
      padding-right: 58px;
    `}
  @media (max-width: ${PHONE}px) {
    position: relative;
    flex: none;
    display: flex;
    gap: 14px;
    min-height: ${({ $clear }) => ($clear ? 0 : 120)}px;
    padding: 24px 62px 12px 16px;
    touch-action: none;
    user-select: none;
    cursor: grab;
  }
`
const Handle = styled.button`
  position: absolute;
  inset: 0 0 auto;
  height: 40px;
  margin: auto;
  width: 120px;
  padding: 0;
  background: none;
  border: 0;
  cursor: inherit;

  &::before {
    content: '';
    position: absolute;
    top: 9px;
    left: 38px;
    width: 44px;
    height: 4px;
    border-radius: 2px;
    background: ${SOFT_INK};
  }
`
const Thumb = styled.img`
  flex: none;
  width: 84px;
  height: 84px;
  object-fit: cover;
  border-radius: 3px;
  background: ${WASH};
`
const Text = styled.p`
  margin: 0;
`
const Rank = styled(Text)`
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 3px;
  color: ${SOFT_INK};
  font-size: 15px;
`
const Latin = styled(Text)`
  margin-top: 2px;
  font-style: italic;
  color: ${SOFT_INK};
`
const Body = styled.div`
  padding: 12px 18px 18px;

  > button {
    width: 100%;
    margin-top: 14px;
  }
  @media (max-width: ${PHONE}px) {
    padding: 4px 16px 0;
  }
`
const Count = styled(Text)`
  b {
    margin-right: 3px;
    font: 600 34px/1 ${FONT};
  }
`
const Native = styled(Text)`
  margin-top: 10px;
  padding-left: 27px;

  svg {
    float: left;
    width: 20px;
    height: 20px;
    margin: 1px 0 0 -27px;
    overflow: visible;
  }
`
const Plain = styled(Native)`
  padding-left: 0;
`
const Species = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 10px;

  button {
    display: flex;
    flex-direction: column;
    padding: 0;
    font: inherit;
    font-size: 14px;
    line-height: 1.2;
    text-align: left;
    color: ${INK};
    background: none;
    border: 0;
    cursor: pointer;
  }
  button:hover > span {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  div {
    position: relative;
    display: grid;
    place-content: center;
    width: 100%;
    margin-bottom: 5px;
    overflow: hidden;
    aspect-ratio: 1;
    border-radius: 3px;
    background: ${WASH};
  }
  img {
    position: absolute;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  button > span {
    max-width: 100%;
    overflow-wrap: break-word;
  }
  small {
    position: relative;
    font-size: 14px;
    color: ${SOFT_INK};
  }
`
// The way up the tree: a line in the branch's colour with a dot for each group.
const Line = styled.ol<{ $color: string }>`
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    position: relative;
    display: grid;
    grid-template-columns: 82px minmax(0, 1fr) auto;
    column-gap: 8px;
    align-items: center;
    min-height: 28px;
    padding-left: 20px;
  }
  li::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 4px;
    width: 2px;
    background: ${({ $color }) => $color};
  }
  li:first-child::before {
    top: 50%;
  }
  li:last-child::before {
    bottom: 50%;
  }
  li::after {
    content: '';
    position: absolute;
    top: calc(50% - 5px);
    left: 0;
    width: 10px;
    height: 10px;
    border: 2px solid ${({ $color }) => $color};
    border-radius: 50%;
    background: ${CARD};
  }
  li[data-node]::after {
    background: ${({ $color }) => $color};
  }
  li > span:first-child,
  small {
    font-size: 15px;
    color: ${SOFT_INK};
  }
  button {
    justify-self: start;
    max-width: 100%;
    min-height: 28px;
    padding: 0;
    font: inherit;
    text-align: left;
    color: ${ACCENT};
    text-decoration: underline;
    text-underline-offset: 3px;
    background: none;
    border: 0;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
  button:hover {
    color: ${INK};
  }
  @media (max-width: ${PHONE}px) {
    button {
      min-height: 40px;
      min-width: 100%;
    }
  }
`
const Links = styled(Text)`
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  margin-top: 16px;
  padding-top: 8px;
  border-top: 1px solid ${RULE};

  a {
    padding: 4px 0;
  }
  @media (max-width: ${PHONE}px) {
    a {
      padding: 10px 0;
    }
  }
`
const Credit = styled(Text)`
  margin-top: 6px;
  font-size: 13px;
  color: ${SOFT_INK};
`

const FlagIcon = ({ kind }: { kind: StatusKind }) => {
  const { fill, line, shape, mark, outline } = FLAGS[kind]
  return (
    <svg viewBox="-12 -12 24 24" aria-hidden="true">
      <path
        d={shape}
        fill={fill}
        stroke={outline ? line : 'none'}
        strokeWidth="1.5"
      />
      <path d={mark} fill="none" stroke={line} strokeWidth="2.4" />
    </svg>
  )
}

const NativeStatus = ({ status, place }: { status?: Status; place: Place }) => {
  const here = place.display_name
  if (!status) return <Plain>No native status found for {here}.</Plain>
  const there = status.place
  const text = {
    native: `Native to ${there}`,
    wider: `Native to ${there}, but not recorded as native to ${here}`,
    introduced: `Not native: introduced in ${there}`,
    naturalized: `Not native: naturalized in ${there}`,
    invasive: `Not native: invasive in ${there}`,
  }[status.kind]
  return (
    <Native>
      <FlagIcon kind={status.kind} /> {text} (
      <a href={status.link} target="_blank" rel="noopener noreferrer">
        {status.source}
      </a>
      ).{status.note && ` ${status.note}.`}
    </Native>
  )
}

// How old it is, and how that is known.
const DateSource = ({ node }: { node: TreeNode }) => {
  if (node.dated === 'estimate')
    return <>Estimated from the age of {node.basis}.</>
  if (node.dated === 'fitted')
    return <>Estimated to fit the older dates inside it.</>
  if (node.dated === 'table')
    return <>An approximate date, not checked against a study.</>
  return (
    <>
      Dated by published studies, via{' '}
      <a
        href="https://tree.opentreeoflife.org"
        target="_blank"
        rel="noopener noreferrer"
      >
        Open Tree of Life
      </a>{' '}
      and{' '}
      <a
        href="https://doi.org/10.5281/zenodo.19049120"
        target="_blank"
        rel="noopener noreferrer"
      >
        Duke 2026
      </a>
      .
    </>
  )
}
const Age = ({ node }: { node: TreeNode }) => (
  <>
    <Plain>
      {node.leaf
        ? 'Split from its closest living relatives'
        : 'Its living members last shared an ancestor'}{' '}
      {node.age > 1 ? 'about' : 'around'} {formatAge(node.age)} years ago
      {node.age > 1 ? '' : ' or less'} ({periodOf(node.age)}).
    </Plain>
    <Credit>
      <DateSource node={node} />
    </Credit>
  </>
)

const firstLeaf = (n: TreeNode): TreeNode =>
  n.leaf || !n.kids.length ? n : firstLeaf(n.kids[0])
const leavesOf = (n: TreeNode): TreeNode[] =>
  n.leaf ? [n] : n.kids.flatMap(leavesOf)

// Every main rank above a node. The groups drawn on the tree come with their node.
const lineage = (node: TreeNode) => {
  const drawn: TreeNode[] = []
  for (let p = node.parent; p; p = p.parent) if (!p.fork) drawn.push(p)
  return (firstLeaf(node).lin || [])
    .filter((a) => a.lvl > node.lvl)
    .map((a) => ({
      ...a,
      node: drawn.find((d) => d.rank === a.rank && d.name === a.name),
    }))
    .filter((a) => a.node || MAJOR[a.lvl])
}

type Snap = 'peek' | 'half' | 'full'
const SNAPS: Snap[] = ['peek', 'half', 'full']
const query = `(max-width: ${PHONE}px)`

// On phones the details are a sheet that rests at one of three heights.
const useSheet = (
  node: TreeNode,
  onCover: (height: number) => void,
  onClose: () => void
) => {
  const card = React.useRef<HTMLElement>(null)
  const head = React.useRef<HTMLDivElement>(null)
  const body = React.useRef<HTMLDivElement>(null)
  const drag = React.useRef({ on: false, moved: false, y: 0, h: 0, t: 0, v: 0 })
  const start = React.useRef(0)
  const [phone, setPhone] = React.useState(() => matchMedia(query).matches)
  const [snap, setSnap] = React.useState<Snap>('peek')
  const [heights, setHeights] = React.useState({ peek: 0, half: 0, full: 0 })

  const measure = () => {
    const isPhone = matchMedia(query).matches
    setPhone(isPhone)
    if (!isPhone || !body.current) return onCover(0)
    const safe = parseFloat(getComputedStyle(body.current).paddingBottom) - 16
    const peek = head.current!.offsetHeight + 4 + Math.max(0, safe)
    const full =
      innerHeight - card.current!.parentElement!.getBoundingClientRect().top
    const half = Math.min(full, Math.max(peek + 90, Math.round(full * 0.52)))
    setHeights((now) =>
      now.peek === peek && now.half === half && now.full === full
        ? now
        : { peek, half, full }
    )
    onCover(snap === 'peek' ? peek : half)
  }

  // Before the page moves the tree, so it knows how much of it is covered.
  React.useLayoutEffect(measure, [node, snap, phone])
  React.useLayoutEffect(() => {
    // Following a link in a full sheet should show where it leads.
    setSnap((now) => (now === 'full' ? 'half' : now))
    if (body.current) body.current.scrollTop = 0
    // The button that led here may be gone; keep the keyboard's place.
    if (!document.activeElement || document.activeElement === document.body)
      card.current?.focus({ preventScroll: true })
  }, [node])
  React.useEffect(() => {
    // Names arrive late and can wrap onto another line.
    const watch = new ResizeObserver(measure)
    if (head.current) watch.observe(head.current)
    addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      removeEventListener('resize', measure)
    }
  }, [snap, phone])
  React.useEffect(() => () => onCover(0), [])

  const dismiss = () => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (still || !card.current) return onClose()
    card.current
      .animate([{}, { transform: 'translateY(100%)' }], {
        duration: 180,
        easing: 'ease-in',
        fill: 'forwards',
      })
      .finished.then(onClose, () => undefined)
  }
  const settle = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d.on) return
    d.on = false
    if (!d.moved) return
    const el = card.current!
    el.style.transition = ''
    // A flick carries on a little in its direction, unless the finger had stopped.
    const flick = e.timeStamp - d.t < 80 ? d.v * 180 : 0
    const to = d.h + start.current - e.clientY - flick
    if (e.type === 'pointerup' && to < heights.peek * 0.6) return dismiss()
    const near = (a: Snap, b: Snap) =>
      Math.abs(heights[a] - to) <= Math.abs(heights[b] - to) ? a : b
    const next = SNAPS.reduce(near)
    el.style.transform = ''
    el.style.height = `${heights[next]}px`
    setSnap(next)
  }
  const grip = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button || !e.isPrimary) return
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = e.clientY
      drag.current = {
        on: true,
        moved: false,
        y: e.clientY,
        h: card.current!.offsetHeight,
        t: e.timeStamp,
        v: 0,
      }
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = drag.current
      if (!d.on || (!d.moved && Math.abs(e.clientY - start.current) < 6)) return
      d.moved = true
      d.v = (e.clientY - d.y) / Math.max(1, e.timeStamp - d.t)
      d.y = e.clientY
      d.t = e.timeStamp
      const h = Math.min(heights.full, d.h + start.current - e.clientY)
      const { style } = card.current!
      style.transition = 'none'
      style.height = `${Math.max(heights.peek, h)}px`
      style.transform = `translateY(${Math.max(0, heights.peek - h)}px)`
    },
    onPointerUp: settle,
    onPointerCancel: settle,
    // A tap, or Enter on the handle, does the same as a drag.
    onClick: (e: React.MouseEvent) => {
      if (e.detail && drag.current.moved) return
      setSnap(SNAPS[(SNAPS.indexOf(snap) + 1) % SNAPS.length])
    },
  }
  return { card, head, body, phone, snap, setSnap, heights, grip }
}

interface Props {
  node: TreeNode
  user: string
  found: Place | null // where the finds shown were made
  place?: Place // where the native status is for, once known
  onPick: (node: TreeNode) => void
  onFocus: (id: number | null) => void
  onClose: () => void
  onCover: (height: number) => void // how much of the page's foot the sheet hides
}

const Details = ({
  node,
  user,
  found,
  place,
  onPick,
  onFocus,
  onClose,
  onCover,
}: Props) => {
  const { card, head, body, phone, snap, setSnap, heights, grip } = useSheet(
    node,
    onCover,
    onClose
  )
  const photo = node.leaf && photoUrl(node, 'medium')
  const obs = node.obs || 0
  const total = node.leaf
    ? `${obs.toLocaleString()} observation${obs === 1 ? '' : 's'}`
    : `${node.n.toLocaleString()} find${node.n === 1 ? '' : 's'}`
  const above = lineage(node)
  const most = React.useMemo(
    () =>
      node.leaf
        ? []
        : leavesOf(node)
            .sort((a, b) => (b.obs || 0) - (a.obs || 0))
            .slice(0, TOP),
    [node]
  )
  const open = snap !== 'peek'

  const picture = photo && <Photo key={photo} src={photo} alt="" />
  const top = (
    <Head ref={head} $clear={!photo} {...(phone ? grip : {})}>
      {phone && (
        <Handle
          type="button"
          aria-expanded={open}
          aria-label={snap === 'full' ? 'Show less' : 'Show more'}
        />
      )}
      {phone && !open && photo && (
        <Thumb key={photo} src={photoUrl(node, 'small')} alt="" />
      )}
      <div>
        <Rank>
          <Dot $color={node.color} />
          {phone && !open ? total : cap(node.rank)}
        </Rank>
        <h2>{label(node)}</h2>
        {node.common && <Latin>{node.name}</Latin>}
      </div>
    </Head>
  )
  const rest = (
    <Body>
      {node.leaf ? (
        <Count>
          <b>{obs.toLocaleString()}</b> observation{obs === 1 ? '' : 's'}
          {found && ` in ${found.display_name}`}
          {node.lvl > 10 && `. Identified to ${node.rank} so far`}
        </Count>
      ) : (
        <Count>
          <b>{node.n.toLocaleString()}</b> different find
          {node.n === 1 ? '' : 's'} in this {node.rank}
        </Count>
      )}
      <Age node={node} />
      {node.leaf && place && (
        <NativeStatus status={node.status} place={place} />
      )}
      {!node.leaf && (node.top || node.n > 1) && (
        <Button
          type="button"
          onClick={() => onFocus(node.top ? null : Number(node.id))}
        >
          {node.top ? 'Show the whole tree' : 'Filter the tree by this'}
        </Button>
      )}
      {most.length > 0 && (
        <>
          <h3>Most observed</h3>
          <Species>
            {most.map((n) => (
              <button type="button" key={n.id} onClick={() => onPick(n)}>
                <div>
                  {n.photo ? (
                    <img src={photoUrl(n, 'small')} alt="" />
                  ) : (
                    <Dot $color={n.color} />
                  )}
                </div>
                <span>{label(n)}</span>
                <small>
                  {(n.obs || 0).toLocaleString()}
                  <Hidden> observations</Hidden>
                </small>
              </button>
            ))}
          </Species>
        </>
      )}
      {above.length > 0 && (
        <>
          <h3>Belongs to</h3>
          <Line $color={node.color}>
            {above.map((a) => (
              <li key={a.rank + a.name} data-node={a.node ? '' : undefined}>
                <span>{cap(a.rank)}</span>
                {a.node ? (
                  <button type="button" onClick={() => onPick(a.node!)}>
                    {shortLabel(a.node)}
                  </button>
                ) : (
                  <span>{a.name}</span>
                )}
                {a.node && <small>{a.node.age.toLocaleString()} Ma</small>}
              </li>
            ))}
          </Line>
        </>
      )}
      <Links>
        <a
          href={`${INAT}/observations?user_id=${encodeURIComponent(user)}&taxon_id=${node.id}&place_id=${found?.id || 'any'}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          See observations
        </a>
        <a
          href={`${INAT}/taxa/${node.id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          About this {node.rank}
        </a>
      </Links>
      {photo && node.photo?.attribution && (
        <Credit>Photo: {node.photo.attribution}</Credit>
      )}
    </Body>
  )

  return (
    <Card
      ref={card}
      aria-label={label(node)}
      tabIndex={-1}
      $color={node.color}
      style={phone ? { height: heights[snap] || undefined } : undefined}
    >
      {phone && top}
      <Scroller ref={body} onFocus={() => phone && !open && setSnap('half')}>
        {picture}
        {!phone && top}
        {rest}
      </Scroller>
      <Close type="button" aria-label="Close" onClick={onClose}>
        <svg viewBox="0 0 14 14" aria-hidden="true">
          <path d="M2 2l10 10M12 2L2 12" stroke={INK} strokeWidth="2" />
        </svg>
      </Close>
    </Card>
  )
}

export default Details
