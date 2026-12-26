import * as React from 'react'
import styled, { createGlobalStyle } from 'styled-components'

import SEO from '../../components/seo'
import BarlowCondensed from './components/BarlowCondensed-SemiBold.woff2'
import BarlowSemiCondensed from './components/BarlowSemiCondensed-Medium.woff2'
import { ApiError, fetchTaxa, loadUser } from './components/inaturalist'
import { cap, label, photoUrl, shortLabel } from './components/labels'
import { layoutTree } from './components/layout'
import { buildTree, MAJOR } from './components/tree'
import type { Leaf, TreeNode } from './components/types'
import {
  BACKGROUND,
  createTreeView,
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
  align-items: center;
  gap: 10px 18px;
  padding: 14px 18px 26px;
  pointer-events: none;
  background: linear-gradient(${BACKGROUND} 60%, transparent);

  h1 {
    margin: 0;
    font: 600 30px/1 ${FONT};
  }
  p {
    margin: 3px 0 0;
    font-size: 15px;
    color: ${SOFT};
  }
  > :first-child {
    margin-right: auto;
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
const Field = styled.div`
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
    min-width: 0;
  }
`
const Results = styled.div`
  position: absolute;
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

interface Tree {
  user: string
  root: TreeNode
  nodes: TreeNode[]
  leaves: Leaf[]
}

const summary = (leaves: Leaf[]) => {
  const species = leaves.filter((l) => l.rank_level <= 10).length
  const broader = leaves.length - species
  return (
    `${species.toLocaleString()} species` +
    (broader
      ? ` and ${broader.toLocaleString()} identified only to a broader group`
      : '')
  )
}

const search = (tree: Tree, query: string) => {
  const q = query.trim().toLowerCase()
  return tree.nodes
    .filter(
      (n) =>
        !n.twig &&
        n !== tree.root &&
        (label(n).toLowerCase().includes(q) || n.name.toLowerCase().includes(q))
    )
    .sort((a, b) => b.n - a.n)
    .slice(0, 30)
}

const NodeDetails = ({
  node,
  user,
  onClose,
}: {
  node: TreeNode
  user: string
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
            {node.lvl > 10 && `. Identified to ${node.rank} so far`}
          </p>
        ) : (
          <p>
            {node.n.toLocaleString()} different find{node.n === 1 ? '' : 's'} in
            this {node.rank}
          </p>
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
          href={`${INAT}/observations?user_id=${encodeURIComponent(user)}&taxon_id=${node.id}&place_id=any`}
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
  const view = React.useRef<TreeView | null>(null)
  const run = React.useRef(0)
  const [name, setName] = React.useState(DEFAULT_USER)
  const [tree, setTree] = React.useState<Tree | null>(null)
  const [message, setMessage] = React.useState('')
  const [picked, setPicked] = React.useState<TreeNode | null>(null)
  const [query, setQuery] = React.useState('')
  // Group names are filled in on the nodes after the first draw.
  const [, setNamed] = React.useState(0)

  const pick = (node: TreeNode | null, travel = !!node && !node.leaf) => {
    setQuery('')
    // The root has nothing to describe.
    const shown = node && node.rank !== 'root' ? node : null
    setPicked(shown)
    view.current?.select(shown)
    if (node && travel) view.current?.goTo(node)
  }

  const grow = async (user: string) => {
    const me = ++run.current
    const stale = () => me !== run.current
    const say = (text: string) => {
      if (!stale()) setMessage(text)
    }
    setTree(null)
    pick(null)
    view.current?.clear()
    say(`Asking iNaturalist for ${user}'s species`)
    try {
      const { leaves, info } = await loadUser(user, say)
      if (stale() || !view.current) return
      if (!leaves.length) {
        say(`${user} has no observations with an identification yet.`)
        return
      }
      window.history.replaceState(
        window.history.state,
        '',
        user === DEFAULT_USER
          ? window.location.pathname
          : `?user=${encodeURIComponent(user)}`
      )
      say('Growing the tree')
      await Promise.all([
        document.fonts.load(`600 20px ${FONT}`),
        document.fonts.load(`500 12px ${FONT_SMALL}`),
      ]).catch(() => undefined)
      const root = buildTree(leaves, info)
      const nodes = await layoutTree(root, view.current.aspect(), stale)
      if (!nodes || stale()) return
      view.current.show(root, nodes)
      setTree({ user, root, nodes, leaves })
      say('')

      const unnamed = new Map(
        nodes
          .filter((n) => !n.leaf && !n.twig && n !== root && !n.common)
          .map((n) => [n.id, n])
      )
      // The tree works without common names, so a failure here is not shown.
      await fetchTaxa([...unnamed.keys()], (taxa) => {
        if (stale()) return
        taxa.forEach((t) => {
          const node = unnamed.get(t.id)
          if (node) node.common = t.preferred_common_name
        })
        setNamed((n) => n + 1)
        view.current?.redraw()
      }).catch(() => undefined)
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
    view.current = createTreeView(canvas.current!, (n) => pick(n))
    const user =
      new URLSearchParams(window.location.search).get('user') || DEFAULT_USER
    setName(user)
    grow(user)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') pick(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      run.current++
      window.removeEventListener('keydown', onKey)
      view.current?.destroy()
      view.current = null
    }
  }, [])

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
      <Header>
        <div>
          <h1>{tree ? `${tree.user}'s Tree of Life` : 'Tree of Life'}</h1>
          {tree && <p>{summary(tree.leaves)}</p>}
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
        <Field>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (name.trim()) grow(name.trim())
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
      <Kingdoms aria-label="Kingdoms">
        {tree &&
          [...tree.root.kids]
            .sort((a, b) => b.n - a.n)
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
          onClose={() => pick(null)}
        />
      )}
    </Wrapper>
  )
}

export default TreeOfLife
