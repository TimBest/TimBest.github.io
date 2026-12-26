import * as React from 'react'
import styled, { createGlobalStyle } from 'styled-components'

import SEO from '../../components/seo'
import BarlowCondensed from './components/BarlowCondensed-SemiBold.woff2'
import BarlowSemiCondensed from './components/BarlowSemiCondensed-Medium.woff2'
import {
  ApiError,
  fetchTaxa,
  loadPlace,
  loadPlaces,
  loadUser,
} from './components/inaturalist'
import { cap, label, photoUrl, shortLabel } from './components/labels'
import { layoutTree } from './components/layout'
import { loadStatuses } from './components/native'
import PlacePicker, { type FoundPlaces } from './components/PlacePicker'
import { buildTree, MAJOR } from './components/tree'
import type {
  Leaf,
  Place,
  Status,
  StatusKind,
  Taxon,
  TreeNode,
} from './components/types'
import {
  BACKGROUND,
  createTreeView,
  FLAGS,
  FONT,
  FONT_SMALL,
  TreeView,
} from './components/view'

const DEFAULT_USER = 'timothybest'
const INAT = 'https://www.inaturalist.org'
const PANEL = '#172223'
const LINE = '#3b4d4e'
const SOFT = '#aebdb9'
const ACCENT = '#8fd16a'

const Fonts = createGlobalStyle`
  @font-face {
    font-family: 'Barlow Condensed';
    src: url(${BarlowCondensed}) format('woff2');
    font-weight: 600;
    font-display: swap;
  }
  @font-face {
    font-family: 'Barlow Semi Condensed';
    src: url(${BarlowSemiCondensed}) format('woff2');
    font-weight: 500;
    font-display: swap;
  }
`
const Wrapper = styled.div`
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: ${BACKGROUND};
  color: #f3f1e7;
  font: 500 16px/1.35 ${FONT_SMALL};

  *,
  *::before {
    box-sizing: border-box;
  }
  :focus-visible {
    outline: 2px solid ${ACCENT};
    outline-offset: 2px;
  }
  input,
  button {
    font: inherit;
    color: inherit;
    background: ${PANEL};
    border: 1px solid ${LINE};
    border-radius: 6px;
    height: 40px;
    padding: 0 12px;
  }
  button {
    cursor: pointer;
  }
  button:hover {
    border-color: ${SOFT};
  }
  input {
    width: 190px;
    min-width: 0;
  }
  input::placeholder {
    color: ${SOFT};
  }
  @media (max-width: 700px) {
    input {
      width: 100%;
    }
  }
`
const Canvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;

  &:focus-visible {
    outline-offset: -3px;
  }
  &.hit {
    cursor: pointer;
  }
  &.drag {
    cursor: grabbing;
  }
`
const Header = styled.header`
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 10px 18px;
  padding: 14px 18px 26px;
  pointer-events: none;
  background: linear-gradient(${BACKGROUND} calc(100% - 24px), transparent);

  h1 {
    margin: 0;
    font: 600 30px/1 ${FONT};
  }
  > :first-child {
    margin-right: auto;
  }
  > :first-child > p {
    margin: 3px 0 0;
    font-size: 15px;
    color: ${SOFT};
  }
  > :first-child > button {
    height: 34px;
    margin-top: 8px;
    pointer-events: auto;
  }
  @media (max-width: 700px) {
    padding: 10px 12px 26px;
    h1 {
      font-size: 24px;
    }
    > :first-child {
      width: 100%;
    }
  }
`
const Field = styled.div<{ $wide?: boolean }>`
  position: relative;
  pointer-events: auto;

  form {
    display: flex;
    gap: 6px;
  }
  form button {
    background: ${ACCENT};
    border-color: ${ACCENT};
    color: #14210d;
  }
  @media (max-width: 700px) {
    flex: 1 1 0;
    min-width: ${({ $wide }) => ($wide ? '100%' : 0)};
    order: ${({ $wide }) => ($wide ? 1 : 0)};
  }
`
const Results = styled.div`
  position: absolute;
  z-index: 3;
  top: 46px;
  right: 0;
  width: 290px;
  max-height: 50vh;
  overflow: auto;
  background: ${PANEL};
  border: 1px solid ${LINE};
  border-radius: 6px;

  button {
    display: block;
    width: 100%;
    height: auto;
    padding: 8px 12px;
    text-align: left;
    border: 0;
    border-radius: 0;
  }
  button:hover,
  button:focus {
    background: #25383a;
  }
  button[aria-current] {
    background: #25383a;
  }
  i,
  p {
    color: ${SOFT};
  }
  p {
    margin: 0;
    padding: 10px 12px;
  }
  @media (max-width: 700px) {
    right: auto;
    left: 0;
  }
`
const Credits = styled.p`
  font-size: 13px;

  a {
    color: inherit;
    pointer-events: auto;
  }
`
const Legend = styled.ul`
  display: flex;
  flex-wrap: wrap;
  gap: 2px 14px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 15px;

  svg {
    width: 17px;
    height: 17px;
    margin-right: 5px;
    vertical-align: -3px;
  }
  b {
    margin-left: 5px;
    font-weight: 500;
    color: ${SOFT};
  }
`
const Message = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  padding: 24px;
  text-align: center;
  font-size: 19px;
  pointer-events: none;
`
const Kingdoms = styled.nav`
  position: absolute;
  left: 18px;
  bottom: 16px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: calc(100% - 180px);

  button {
    height: 34px;
    white-space: nowrap;
    font-size: 15px;
  }
  span {
    margin-left: 6px;
    color: ${SOFT};
  }
  @media (max-width: 700px) {
    left: 12px;
    right: 12px;
    bottom: 62px;
    max-width: none;
    flex-wrap: nowrap;
    overflow-x: auto;
  }
`
const Dot = styled.i<{ $color: string }>`
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 7px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
`
const Zoom = styled.div`
  position: absolute;
  right: 18px;
  bottom: 16px;
  display: flex;
  gap: 6px;

  button {
    min-width: 40px;
  }
  @media (max-width: 700px) {
    right: 12px;
    bottom: 12px;
  }
`
const Details = styled.aside`
  position: absolute;
  z-index: 2;
  top: 76px;
  right: 18px;
  width: 310px;
  max-height: calc(100% - 150px);
  overflow: auto;
  background: ${PANEL};
  border: 1px solid ${LINE};
  border-radius: 10px;

  img {
    display: block;
    width: 100%;
    height: 210px;
    object-fit: cover;
  }
  > div {
    padding: 14px 16px 16px;
  }
  h2 {
    margin: 0 34px 2px 0;
    font: 600 25px/1.1 ${FONT};
    overflow-wrap: anywhere;
  }
  p {
    margin: 0 0 10px;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 2px 12px;
    margin: 0 0 12px;
    font-size: 15px;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  dt,
  small,
  p i {
    color: ${SOFT};
  }
  small {
    display: block;
    margin-top: 8px;
    font-size: 13px;
  }
  a {
    display: inline-block;
    margin-right: 14px;
    padding: 4px 0;
    color: ${ACCENT};
  }
  > div > button {
    display: block;
    width: 100%;
    margin-bottom: 10px;
  }
  > button {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 36px;
    height: 36px;
    padding: 0;
  }
  @media (max-width: 700px) {
    inset: auto 0 0;
    width: 100%;
    max-height: 58%;
    border-radius: 12px 12px 0 0;
    img {
      height: 150px;
    }
  }
`

interface Data {
  user: string
  place: Place | null // only what was found here
  leaves: Leaf[]
  info: Map<number, Taxon>
}
interface Tree extends Data {
  root: TreeNode
  nodes: TreeNode[]
  branches: TreeNode[] // first groups above the root, for the shortcuts
}
interface Flagged {
  place: Place
  statuses: Map<number, Status>
}

const summary = ({ nodes, place }: Tree) => {
  const leaves = nodes.filter((n) => n.leaf)
  const species = leaves.filter((l) => l.lvl <= 10).length
  const broader = leaves.length - species
  return (
    `${species.toLocaleString()} species` +
    (broader
      ? ` and ${broader.toLocaleString()} identified only to a broader group`
      : '') +
    (place ? `, found in ${place.display_name}` : '')
  )
}

const search = (tree: Tree, query: string) => {
  const q = query.trim().toLowerCase()
  return tree.nodes
    .filter(
      (n) =>
        n !== tree.root &&
        (label(n).toLowerCase().includes(q) || n.name.toLowerCase().includes(q))
    )
    .sort((a, b) => b.n - a.n)
    .slice(0, 30)
}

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

const FlagLegend = ({ tree, flagged }: { tree: Tree; flagged: Flagged }) => {
  const { place, statuses } = flagged
  const count = (kind?: StatusKind) =>
    tree.nodes.filter(
      (n) => n.leaf && statuses.get(Number(n.id))?.kind === kind
    ).length
  const rows: [StatusKind | undefined, string][] = [
    ['native', 'Native'],
    ['wider', 'Native to a wider area'],
    ['introduced', 'Not native'],
    ['naturalized', 'Naturalized'],
    ['invasive', 'Invasive'],
    [undefined, 'No record'],
  ]
  return (
    <Legend aria-label={`Native status in ${place.display_name}`}>
      {rows.map(
        ([kind, text]) =>
          count(kind) > 0 && (
            <li key={text}>
              {kind && <FlagIcon kind={kind} />}
              {text}
              <b>{count(kind)}</b>
            </li>
          )
      )}
    </Legend>
  )
}

const statusText = (status: Status | undefined, place: Place) => {
  const here = place.display_name
  if (!status) return `No native status found for ${here}.`
  const there = status.place
  const text = {
    native: `Native to ${there}`,
    wider: `Native to ${there}, but not recorded as native to ${here}`,
    introduced: `Not native: introduced in ${there}`,
    naturalized: `Not native: naturalized in ${there}`,
    invasive: `Not native: invasive in ${there}`,
  }[status.kind]
  return `${text} (${status.source}).${status.note ? ` ${status.note}.` : ''}`
}

const NodeDetails = ({
  node,
  user,
  found,
  place,
  onFocus,
  onClose,
}: {
  node: TreeNode
  user: string
  found: Place | null // where the finds shown were made
  place?: Place // where the native status is for, once known
  onFocus: (id: number | null) => void
  onClose: () => void
}) => {
  const photo = node.leaf && photoUrl(node, 'medium')
  const obs = node.obs || 0
  return (
    <Details aria-label={label(node)}>
      {photo && <img key={photo} src={photo} alt="" />}
      <button type="button" aria-label="Close" onClick={onClose}>
        ✕
      </button>
      <div>
        <h2>{label(node)}</h2>
        <p>
          <i>{node.name}</i>
        </p>
        {node.leaf ? (
          <p>
            {obs.toLocaleString()} observation{obs === 1 ? '' : 's'}
            {found && ` in ${found.display_name}`}
            {node.lvl > 10 && `. Identified to ${node.rank} so far`}
          </p>
        ) : (
          <p>
            {node.n.toLocaleString()} different find{node.n === 1 ? '' : 's'} in
            this {node.rank}
          </p>
        )}
        {node.leaf && place && <p>{statusText(node.status, place)}</p>}
        {!node.leaf && (node.top || node.n > 1) && (
          <button
            type="button"
            onClick={() => onFocus(node.top ? null : Number(node.id))}
          >
            {node.top ? 'Show the whole tree' : 'Filter the tree by this'}
          </button>
        )}
        {node.lin && (
          <dl>
            {node.lin
              .filter((a) => MAJOR[a.lvl])
              .map((a) => (
                <React.Fragment key={a.rank}>
                  <dt>{cap(a.rank)}</dt>
                  <dd>{a.name}</dd>
                </React.Fragment>
              ))}
          </dl>
        )}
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
        {photo && node.photo?.attribution && (
          <small>Photo: {node.photo.attribution}</small>
        )}
      </div>
    </Details>
  )
}

const TreeOfLife = () => {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const header = React.useRef<HTMLElement>(null)
  const kingdoms = React.useRef<HTMLElement>(null)
  const view = React.useRef<TreeView | null>(null)
  const run = React.useRef(0)
  const focus = React.useRef<number | null>(null)
  const loaded = React.useRef(new Map<string, Data>())
  const [name, setName] = React.useState(DEFAULT_USER)
  const [data, setData] = React.useState<Data | null>(null)
  const [tree, setTree] = React.useState<Tree | null>(null)
  const [message, setMessage] = React.useState('')
  const [picked, setPicked] = React.useState<TreeNode | null>(null)
  const [query, setQuery] = React.useState('')
  const [place, setPlace] = React.useState<Place | null>(null)
  const [asked, setAsked] = React.useState('')
  const [places, setPlaces] = React.useState<FoundPlaces>({
    places: [],
    note: '',
  })
  const [flagged, setFlagged] = React.useState<Flagged | null>(null)
  const [flagNote, setFlagNote] = React.useState('')
  // Group names are filled in on the nodes after the first draw.
  const [, setNamed] = React.useState(0)

  const pick = (node: TreeNode | null, travel = !!node && !node.leaf) => {
    setQuery('')
    // Life itself has nothing to describe.
    const shown = node && node.rank !== 'root' ? node : null
    setPicked(shown)
    view.current?.select(shown)
    if (node && travel) view.current?.goTo(node)
  }

  // Draws everything, or only what sits below one group.
  const plant = async (from: Data, focusId: number | null) => {
    const me = ++run.current
    const stale = () => me !== run.current || !view.current
    focus.current = focusId
    setTree(null)
    pick(null)
    view.current?.clear()
    setMessage('Growing the tree')
    try {
      await Promise.all([
        document.fonts.load(`600 20px ${FONT}`),
        document.fonts.load(`500 12px ${FONT_SMALL}`),
      ]).catch(() => undefined)
      if (stale()) return
      const top = focusId === null ? undefined : from.info.get(focusId)
      const root = buildTree(from.leaves, from.info, top)
      const branches = root.kids.filter((n) => !top || !n.leaf)
      const nodes = await layoutTree(root, view.current!.aspect(), stale)
      if (!nodes || stale()) return
      setTree({ ...from, root, nodes, branches })
      setMessage('')

      const unnamed = new Map(
        nodes
          .filter((n) => !n.leaf && n.rank !== 'root' && !n.common)
          .map((n) => [n.id, n])
      )
      // The tree works without common names, so a failure here is not shown.
      await fetchTaxa([...unnamed.keys()], (taxa) => {
        taxa.forEach((t) => {
          // Kept with the data too, so filtering doesn't ask again.
          const known = from.info.get(t.id)
          if (known) known.preferred_common_name = t.preferred_common_name
          const node = unnamed.get(t.id)
          if (node) node.common = t.preferred_common_name
        })
        if (stale()) return
        setNamed((n) => n + 1)
        view.current?.redraw()
      }).catch(() => undefined)
    } catch (e) {
      if (!stale())
        setMessage('Something went wrong while growing the tree. Try again.')
    }
  }

  const grow = async (
    user: string,
    where: Place | null,
    focusId: number | null = null
  ) => {
    const me = ++run.current
    const say = (text: string) => {
      if (me === run.current) setMessage(text)
    }
    setData(null)
    setTree(null)
    pick(null)
    view.current?.clear()
    focus.current = focusId
    setAsked(user)
    setFlagNote('')
    say(`Asking iNaturalist for ${user}'s species`)
    try {
      const key = `${user}/${where?.id}`
      const found = loaded.current.get(key) || {
        user,
        place: where,
        ...(await loadUser(user, where, say)),
      }
      if (me !== run.current) return
      const { leaves } = found
      if (!leaves.length) {
        say(
          where
            ? `${user} has no finds in ${where.display_name}.`
            : `${user} has no observations with an identification yet.`
        )
        return
      }
      loaded.current.set(key, found)
      setData(found)
      const below = leaves.some(
        (l) => l.id !== focusId && l.ancestor_ids.includes(focusId!)
      )
      plant(found, below ? focusId : null)
    } catch (e) {
      const status = e instanceof ApiError ? e.status : undefined
      say(
        status === 404 || status === 422
          ? `iNaturalist has no user called "${user}". Check the spelling.`
          : e instanceof ApiError
            ? e.message
            : 'Something went wrong while growing the tree. Try again.'
      )
    }
  }

  React.useEffect(() => {
    view.current = createTreeView(
      canvas.current!,
      (n) => pick(n),
      () => ({
        top: header.current?.offsetHeight || 0,
        bottom:
          window.innerHeight -
          (kingdoms.current?.getBoundingClientRect().top ||
            window.innerHeight) +
          10,
      })
    )
    const params = new URLSearchParams(window.location.search)
    const user = params.get('user') || DEFAULT_USER
    setName(user)
    const taxon = Number(params.get('taxon')) || null
    const placeId = params.get('place')
    if (placeId) {
      const me = run.current
      loadPlace(placeId)
        .catch(() => undefined)
        .then((p) => {
          if (me !== run.current) return // something else was chosen meanwhile
          setPlace(p || null)
          grow(user, p || null, taxon)
          if (!p) setFlagNote("Couldn't load the location in this link.")
        })
    } else grow(user, null, taxon)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') pick(null)
    }
    window.addEventListener('keydown', onKey)
    // The controls grow and shrink with their content; keep the tree clear of them.
    const watch = new ResizeObserver(() => view.current?.refit())
    watch.observe(header.current!)
    watch.observe(kingdoms.current!)
    return () => {
      run.current++
      watch.disconnect()
      window.removeEventListener('keydown', onKey)
      view.current?.destroy()
      view.current = null
    }
  }, [])

  React.useEffect(() => {
    if (tree) view.current?.show(tree.root, tree.nodes)
  }, [tree])

  // The places to choose from: only those this user has observed in.
  React.useEffect(() => {
    if (!asked) return undefined
    let live = true
    setPlaces({ places: [], note: 'Reading where the observations are…' })
    loadPlaces(asked, (found, reading, capped) => {
      if (live)
        setPlaces({
          places: found,
          note: reading
            ? 'Reading where the observations are…'
            : capped
              ? 'Places from the latest 5,000 observations.'
              : '',
        })
      return live
    }).catch(() => {
      if (live)
        setPlaces((now) => ({ ...now, note: "Couldn't load every place." }))
    })
    return () => {
      live = false
    }
  }, [asked])

  // Native status for the chosen place.
  React.useEffect(() => {
    setFlagged(null)
    const place = data?.place
    if (!data || !place) return undefined
    let live = true
    setFlagNote(`Checking what's native to ${place.display_name}`)
    loadStatuses(data.user, data.leaves, place)
      .then(({ statuses, missing }) => {
        if (!live) return
        setFlagged({ place, statuses })
        setFlagNote(missing)
      })
      .catch(() => {
        if (live)
          setFlagNote("Couldn't load native status. Choose the location again.")
      })
    return () => {
      live = false
    }
  }, [data])

  React.useEffect(() => {
    if (!tree) return
    for (const n of tree.nodes)
      if (n.leaf) n.status = flagged?.statuses.get(Number(n.id))
    setNamed((n) => n + 1)
    view.current?.redraw()
  }, [tree, flagged])

  // The address always reopens what is on screen.
  React.useEffect(() => {
    if (!tree) return
    const params = new URLSearchParams()
    if (tree.user !== DEFAULT_USER) params.set('user', tree.user)
    if (tree.root.rank !== 'root') params.set('taxon', String(tree.root.id))
    if (tree.place) params.set('place', String(tree.place.id))
    const search = params.toString()
    window.history.replaceState(
      window.history.state,
      '',
      window.location.pathname + (search && `?${search}`)
    )
  }, [tree])

  const choosePlace = (next: Place | null) => {
    setPlace(next)
    grow(tree?.user || name.trim() || DEFAULT_USER, next, focus.current)
  }

  const focused = !!tree && tree.root.rank !== 'root'
  const results = tree && query.trim().length > 1 ? search(tree, query) : null

  return (
    <Wrapper>
      <Fonts />
      <SEO
        lang="en"
        title="Tree of Life"
        description="An evolutionary tree of every species someone has observed on iNaturalist"
      />
      <Canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label="Tree of life. Drag to move, scroll to zoom. Use the search to find a species."
      />
      <Header ref={header}>
        <div>
          <h1>
            {tree
              ? `${tree.user}'s ${focused ? shortLabel(tree.root) : 'Tree of Life'}`
              : 'Tree of Life'}
          </h1>
          {tree && <p>{summary(tree)}</p>}
          {tree && flagged && (
            <>
              <FlagLegend tree={tree} flagged={flagged} />
              <Credits>
                Status from{' '}
                <a href="https://explorer.natureserve.org">
                  NatureServe Explorer
                </a>
                , <a href="https://doi.org/10.5066/P9KFFTOD">US-RIIS</a>, state
                plant lists (
                <a href="https://doi.org/10.7275/HVE4-TS64">Beaury</a>,{' '}
                <a href="https://doi.org/10.7294/JV9X-7656">Lakoba</a>) and{' '}
                <a href={INAT}>iNaturalist</a>
              </Credits>
            </>
          )}
          {flagNote && <p role="status">{flagNote}</p>}
          {focused && (
            <button type="button" onClick={() => plant(tree, null)}>
              Show the whole tree
            </button>
          )}
        </div>
        <Field>
          <input
            type="search"
            placeholder="Find in the tree"
            aria-label="Find in the tree"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {results && (
            <Results>
              {results.map((n) => (
                <button type="button" key={n.id} onClick={() => pick(n, true)}>
                  {label(n)}
                  <br />
                  <i>{n.name}</i>
                </button>
              ))}
              {!results.length && <p>Nothing in this tree matches.</p>}
            </Results>
          )}
        </Field>
        <Field $wide>
          <PlacePicker
            place={place}
            found={places}
            onChange={choosePlace}
            List={Results}
          />
        </Field>
        <Field>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) grow(name.trim(), place)
            }}
          >
            <input
              placeholder="iNaturalist username"
              aria-label="iNaturalist username"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <button type="submit">Grow</button>
          </form>
        </Field>
      </Header>
      <Message role="status">{message}</Message>
      <Kingdoms ref={kingdoms} aria-label="Main branches">
        {tree &&
          [...tree.branches]
            .sort((a, b) => b.n - a.n)
            .slice(0, 8)
            .map((n) => (
              <button type="button" key={n.id} onClick={() => pick(n, true)}>
                <Dot $color={n.color} />
                {shortLabel(n)}
                <span>{n.n.toLocaleString()}</span>
              </button>
            ))}
      </Kingdoms>
      <Zoom>
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => view.current?.zoom(1.5)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => view.current?.zoom(1 / 1.5)}
        >
          −
        </button>
        <button type="button" onClick={() => view.current?.fit()}>
          Fit
        </button>
      </Zoom>
      {picked && tree && (
        <NodeDetails
          node={picked}
          user={tree.user}
          found={tree.place}
          place={flagged?.place}
          onFocus={(id) => plant(tree, id)}
          onClose={() => pick(null)}
        />
      )}
    </Wrapper>
  )
}

export default TreeOfLife
