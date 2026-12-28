import * as React from 'react'
import styled, { createGlobalStyle } from 'styled-components'

import SEO from '../../components/seo'
import { dateTree, loadStudied } from './components/ages'
import BarlowCondensed from './components/BarlowCondensed-SemiBold.woff2'
import BarlowSemiCondensed from './components/BarlowSemiCondensed-Medium.woff2'
import Details from './components/Details'
import { addForks } from './components/forks'
import Growing, { progressOf } from './components/Growing'
import {
  ApiError,
  fetchTaxa,
  loadPlace,
  loadPlaces,
  loadUser,
} from './components/inaturalist'
import { label, shortLabel } from './components/labels'
import { layoutTree } from './components/layout'
import { loadStatuses } from './components/native'
import type { FoundPlaces } from './components/PlacePicker'
import Source from './components/Source'
import {
  ACCENT,
  CARD,
  FONT,
  FONT_SMALL,
  INK,
  PAPER,
  PHONE,
  SOFT_INK,
  WASH,
} from './components/theme'
import type { TimeScale } from './components/time'
import { buildTree } from './components/tree'
import type { Leaf, Place, Status, Taxon, TreeNode } from './components/types'
import { Button, Dot, Input, Row } from './components/ui'
import { createTreeView, TreeView } from './components/view'

const DEFAULT_USER = 'timothybest'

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
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: ${PAPER};
  color: ${INK};
  font: 500 16px/1.35 ${FONT_SMALL};

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
  :focus-visible {
    outline: 2px solid ${ACCENT};
    outline-offset: 2px;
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
  position: relative;
  z-index: 3;
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 28px;
  min-height: 72px;
  padding: 12px max(18px, env(safe-area-inset-right)) 12px
    max(18px, env(safe-area-inset-left));
  background: ${PAPER};
  border-bottom: 1px solid ${INK};

  h1 {
    flex: 1 1 0;
    min-width: 0;
    margin: 0;
    font: 600 clamp(30px, 2.9vw, 42px)/1 ${FONT};
    letter-spacing: -0.005em;
    text-wrap: balance;
  }
  > p {
    flex: 1 0 100%;
    margin: 0;
    font-size: 15px;
    color: ${SOFT_INK};
  }
  @media (max-width: ${PHONE}px) {
    gap: 6px 12px;
    min-height: 0;
    padding: 6px 12px 8px;

    h1 {
      flex: 1 1 32%;
      font-size: 25px;
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
    }
  }
`
// The username is in the button beside it, so phones leave it out of the title.
const Whose = styled.span`
  @media (max-width: ${PHONE}px) {
    position: absolute;
    clip-path: inset(50%);
  }
`
const Chooser = styled.div`
  flex: none;
  max-width: min(360px, 34vw);

  @media (max-width: ${PHONE}px) {
    flex: 0 1 auto;
    max-width: 62%;
  }
`
// On phones its results take the full width of the header.
const Finder = styled.div`
  position: relative;
  flex: none;
  display: flex;
  align-items: center;
  width: clamp(190px, 18vw, 250px);

  > svg {
    z-index: 1;
    flex: none;
    width: 18px;
    margin: 0 -20px 0 2px;
    pointer-events: none;
  }
  > input {
    padding-left: 28px;
  }
  @media (max-width: ${PHONE}px) {
    position: static;
    flex: 1 1 50%;
    order: 1;
    width: auto;
  }
`
const Results = styled.div`
  position: absolute;
  z-index: 2;
  top: calc(100% + 10px);
  right: 0;
  width: 320px;
  max-height: min(60vh, 520px);
  overflow: auto;
  overscroll-behavior: contain;
  background: ${CARD};
  border: 1px solid ${INK};
  border-radius: 3px;

  p {
    margin: 0;
    padding: 12px;
    color: ${SOFT_INK};
  }
  @media (max-width: ${PHONE}px) {
    top: calc(100% - 8px);
    left: 12px;
    right: 12px;
    width: auto;
  }
`
const Whole = styled(Button)`
  span:last-child {
    display: none;
  }
  @media (max-width: ${PHONE}px) {
    order: 1;
    padding: 0 10px;

    span:first-child {
      display: none;
    }
    span:last-child {
      display: inline;
    }
  }
`
// Between header and footer. Only what is put in it can be clicked; the rest is the tree's.
const Middle = styled.main`
  position: relative;
  z-index: 2;
  flex: 1;
  min-height: 0;
  pointer-events: none;
`
const Message = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 26px;
  padding: 24px;
  text-align: center;

  p {
    max-width: 30em;
    min-height: 1.35em;
    margin: 0;
    font-size: 19px;
    font-variant-numeric: tabular-nums;
  }
  strong {
    display: block;
    max-width: 22em;
    font: 600 28px/1.15 ${FONT};
    text-wrap: balance;
  }
  button {
    pointer-events: auto;
  }
`
const Footer = styled.footer`
  position: relative;
  z-index: 1;
  flex: none;
  display: flex;
  align-items: center;
  gap: 18px;
  min-height: 56px;
  padding: 7px max(18px, env(safe-area-inset-right))
    max(7px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  background: ${PAPER};
  border-top: 1px solid ${INK};

  @media (max-width: ${PHONE}px) {
    min-height: 52px;
    padding: 5px 0 max(5px, env(safe-area-inset-bottom));
  }
`
const Kingdoms = styled.nav`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-wrap: wrap;

  button {
    display: flex;
    align-items: center;
    gap: 7px;
    height: 40px;
    padding: 0 10px;
    font: 500 16px/1 ${FONT_SMALL};
    color: ${INK};
    white-space: nowrap;
    background: none;
    border: 0;
    border-radius: 3px;
    cursor: pointer;
  }
  button:hover {
    background: ${WASH};
  }
  button span:last-child {
    color: ${SOFT_INK};
  }
  @media (max-width: ${PHONE}px) {
    flex-wrap: nowrap;
    padding: 0 76px 0 4px;
    overflow-x: auto;
    scrollbar-width: none;
    mask-image: linear-gradient(to left, transparent 62px, #000 92px);

    button:focus-visible {
      outline-offset: -2px;
    }
  }
`
const Zoom = styled.div`
  display: flex;
  gap: 6px;

  &[hidden] {
    display: none;
  }

  button {
    min-width: 40px;
    padding: 0 12px;
  }
  @media (max-width: ${PHONE}px) {
    position: absolute;
    right: 12px;
    bottom: max(5px, env(safe-area-inset-bottom));

    button:not(:last-child) {
      display: none;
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
  scale: TimeScale
  branches: TreeNode[] // first groups above the root, for the shortcuts
}
interface Flagged {
  place: Place
  statuses: Map<number, Status>
}

const shortcuts = (n: TreeNode): TreeNode[] =>
  n.kids.flatMap((k) => (k.fork ? shortcuts(k) : [k]))

const search = (tree: Tree, query: string) => {
  const q = query.trim().toLowerCase()
  return tree.nodes
    .filter(
      (n) =>
        n !== tree.root &&
        !n.fork &&
        (label(n).toLowerCase().includes(q) || n.name.toLowerCase().includes(q))
    )
    .sort((a, b) => b.n - a.n)
    .slice(0, 30)
}

const TreeOfLife = () => {
  const canvas = React.useRef<HTMLCanvasElement>(null)
  const header = React.useRef<HTMLElement>(null)
  const footer = React.useRef<HTMLElement>(null)
  const middle = React.useRef<HTMLElement>(null)
  const sheet = React.useRef(0) // height of the details on a phone
  const tap = React.useRef<[number, number] | null>(null)
  const view = React.useRef<TreeView | null>(null)
  const run = React.useRef(0)
  const focus = React.useRef<number | null>(null)
  const loaded = React.useRef(new Map<string, Data>())
  const [data, setData] = React.useState<Data | null>(null)
  const [tree, setTree] = React.useState<Tree | null>(null)
  const [message, setMessage] = React.useState({ text: '', busy: true })
  const [picked, setPicked] = React.useState<TreeNode | null>(null)
  const [query, setQuery] = React.useState('')
  const [place, setPlace] = React.useState<Place | null>(null)
  const [asked, setAsked] = React.useState('')
  const [user, setUser] = React.useState(DEFAULT_USER)
  const [choosing, setChoosing] = React.useState(false)
  const [lift, setLift] = React.useState(0) // keeps the Fit button above the sheet
  const [trip, setTrip] = React.useState<{
    node: TreeNode
    travel: boolean
  } | null>(null)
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
    setTrip(node && { node, travel })
  }

  // The space the controls take from the tree.
  const insets = () => {
    const card = middle.current?.querySelector('aside')
    const covered = {
      top: header.current?.offsetHeight || 0,
      bottom: Math.max(footer.current?.offsetHeight || 0, sheet.current) + 10,
      right: card && !sheet.current ? card.offsetWidth + 24 : 0,
    }
    return covered
  }

  // Once the details are open, so the tree can move clear of them.
  React.useEffect(() => {
    if (!trip) return
    const { bottom, right } = insets()
    const [x, y] = tap.current || [0, 0]
    const hidden = x > innerWidth - right || y > innerHeight - bottom
    if (trip.travel || hidden) view.current?.goTo(trip.node)
    tap.current = null
  }, [trip])

  const cover = (height: number) => {
    sheet.current = height
    setLift(height)
  }

  // Draws everything, or only what sits below one group.
  const plant = async (from: Data, focusId: number | null) => {
    const me = ++run.current
    const stale = () => me !== run.current || !view.current
    focus.current = focusId
    setTree(null)
    pick(null)
    view.current?.clear()
    setMessage({ text: 'Growing the tree', busy: true })
    try {
      await Promise.all([
        document.fonts.load(`600 20px ${FONT}`),
        document.fonts.load(`500 12px ${FONT_SMALL}`),
      ]).catch(() => undefined)
      if (stale()) return
      const top = focusId === null ? undefined : from.info.get(focusId)
      const root = buildTree(from.leaves, from.info, top)
      const branches = shortcuts(root).filter((n) => !top || !n.leaf)
      const studied = await loadStudied()
      if (stale()) return
      addForks(root, studied)
      dateTree(root, studied)
      const { nodes, scale } = layoutTree(root, view.current!.aspect())
      setTree({ ...from, root, nodes, scale, branches })
      setMessage({ text: '', busy: false })

      const unnamed = new Map(
        nodes
          .filter((n) => !n.leaf && !n.fork && n.rank !== 'root' && !n.common)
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
        setMessage({
          text: 'Something went wrong while growing the tree. Try again.',
          busy: false,
        })
    }
  }

  const grow = async (
    user: string,
    where: Place | null,
    focusId: number | null = null
  ) => {
    const me = ++run.current
    const say = (text: string, busy = true) => {
      if (me === run.current) setMessage({ text, busy })
    }
    setData(null)
    setTree(null)
    pick(null)
    view.current?.clear()
    focus.current = focusId
    setAsked(user)
    setUser(user)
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
            : `${user} has no observations with an identification yet.`,
          false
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
            : 'Something went wrong while growing the tree. Try again.',
        false
      )
    }
  }

  React.useEffect(() => {
    view.current = createTreeView(canvas.current!, (n) => pick(n), insets)
    const params = new URLSearchParams(window.location.search)
    const user = params.get('user') || DEFAULT_USER
    setUser(user)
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
    watch.observe(footer.current!)
    return () => {
      run.current++
      watch.disconnect()
      window.removeEventListener('keydown', onKey)
      view.current?.destroy()
      view.current = null
    }
  }, [])

  React.useEffect(() => {
    if (tree) view.current?.show(tree.root, tree.nodes, tree.scale)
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
    grow(user, next, focus.current)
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
        // Lets the page reach around an iPhone's home bar; the controls keep clear of it.
        meta={[
          {
            name: 'viewport',
            content: 'width=device-width, initial-scale=1, viewport-fit=cover',
          },
        ]}
      />
      <Canvas
        ref={canvas}
        tabIndex={0}
        role="img"
        aria-label="Tree of life. Today is at the top and older splits are further down. Drag to move, scroll to zoom. Use the search to find a species."
        onPointerUpCapture={(e) => {
          tap.current = [e.clientX, e.clientY]
        }}
      />
      <Header ref={header}>
        <h1>
          {tree && <Whose>{tree.user}&apos;s </Whose>}
          {focused ? shortLabel(tree.root) : 'Tree of Life'}
        </h1>
        {focused && (
          <Whole type="button" onClick={() => plant(tree, null)}>
            <span>Show the whole tree</span>
            <span>Whole tree</span>
          </Whole>
        )}
        <Chooser>
          <Source
            user={user}
            place={place}
            places={places}
            open={choosing}
            setOpen={setChoosing}
            onUser={(next) => grow(next, place)}
            onPlace={choosePlace}
          />
        </Chooser>
        <Finder>
          <svg viewBox="0 0 18 18" aria-hidden="true">
            <path
              d="M12 12l5 5M7.5 13.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12z"
              fill="none"
              stroke={INK}
              strokeWidth="1.8"
            />
          </svg>
          <Input
            type="search"
            placeholder="Find in the tree"
            aria-label="Find in the tree"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Escape clears the search first, then closes the details.
              if (e.key !== 'Escape' || !query) return
              e.stopPropagation()
              setQuery('')
            }}
          />
          {results && (
            <Results>
              {results.map((n) => (
                <Row type="button" key={n.id} onClick={() => pick(n, true)}>
                  <Dot $color={n.color} />
                  <span>
                    {label(n)}
                    <br />
                    <i>{n.name}</i>
                  </span>
                </Row>
              ))}
              {!results.length && <p>Nothing in this tree matches.</p>}
            </Results>
          )}
        </Finder>
        {flagNote && <p role="status">{flagNote}</p>}
      </Header>
      <Middle ref={middle}>
        <Message>
          {message.busy && <Growing progress={progressOf(message.text)} />}
          <div role="status">
            {message.busy ? (
              <p>{message.text}</p>
            ) : (
              message.text && <strong>{message.text}</strong>
            )}
          </div>
          {!message.busy && message.text && (
            <Button type="button" onClick={() => setChoosing(true)}>
              Change user or location
            </Button>
          )}
        </Message>
        {picked && tree && (
          <Details
            node={picked}
            user={tree.user}
            found={tree.place}
            place={flagged?.place}
            onPick={(n) => pick(n, true)}
            onFocus={(id) => plant(tree, id)}
            onClose={() => {
              pick(null)
              canvas.current?.focus({ preventScroll: true })
            }}
            onCover={cover}
          />
        )}
      </Middle>
      <Footer ref={footer}>
        <Kingdoms aria-label="Main branches">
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
        <Zoom hidden={!tree} style={lift ? { bottom: lift + 10 } : undefined}>
          <Button
            type="button"
            aria-label="Zoom in"
            onClick={() => view.current?.zoom(1.5)}
          >
            +
          </Button>
          <Button
            type="button"
            aria-label="Zoom out"
            onClick={() => view.current?.zoom(1 / 1.5)}
          >
            −
          </Button>
          <Button type="button" onClick={() => view.current?.fit()}>
            Fit
          </Button>
        </Zoom>
      </Footer>
    </Wrapper>
  )
}

export default TreeOfLife
