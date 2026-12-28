import { type TimeScale, timeScale } from './time'
import type { TreeNode } from './types'

export const LEAF_R = 38
export const SLOT = 49 // half the width of a photo and its label
const LABEL = 30 // room for a name under its photo
const BEND = 13 // how round the corners of a branch are
const MAX_ROOM = 400
const FORK = BEND * 2 + 4 // the height a fork takes up

const edgeW = (n: TreeNode) => (n.leaf ? 2.5 : 3 + 1.6 * Math.log2(n.n + 1))
// A group is little more than its name on the branch, so that the photos get the room.
const nodeR = (n: TreeNode) =>
  n.fork ? 0 : n.leaf ? LEAF_R : n.top ? 24 : n.lvl >= 50 ? 19 : 15
const NAME = 48 // half the width kept free for a group's name
const under = (n: TreeNode) => (n.fork ? 0 : n.leaf ? n.r + LABEL : n.r + 2)

// How far a branch and all that grows on it reach to either side of its foot, strip by strip.
interface Outline {
  left: Map<number, number>
  right: Map<number, number>
}
interface Block {
  n: TreeNode
  y: number
  kids: { block: Block; dx: number }[]
  outline: Outline
}

const cover = (
  { left, right }: Outline,
  step: number,
  y0: number,
  y1: number,
  x0: number,
  x1: number
) => {
  for (let s = Math.floor(y0 / step); s <= Math.floor(y1 / step); s++) {
    left.set(s, Math.min(left.get(s) ?? Infinity, x0))
    right.set(s, Math.max(right.get(s) ?? -Infinity, x1))
  }
}

// Puts branches side by side, as close as their outlines allow. Whatever belongs together
// stays in one block, so close relatives are always neighbours.
function join(n: TreeNode, y: number, kids: Block[], step: number): Block {
  const outline: Outline = { left: new Map(), right: new Map() }
  const bar = y - n.r
  // The branch with the youngest finds goes straight up, the rest take turns beside it.
  const order = [...kids].sort((a, b) => b.n.n - a.n.n || a.y - b.y)
  const placed: { block: Block; dx: number }[] = []
  let reach = [0, 0]
  for (const block of order) {
    const side = {
      left: new Map(block.outline.left),
      right: new Map(block.outline.right),
    }
    const half = block.n.w / 2 + 5
    cover(side, step, block.y, bar, -half, half)
    let dx = 0
    if (placed.length) {
      const gap = 4 + 5 * Math.log2(block.n.n)
      let toRight = 0,
        toLeft = 0
      for (const [s, x] of side.left)
        if (outline.right.has(s))
          toRight = Math.max(toRight, outline.right.get(s)! - x + gap)
      for (const [s, x] of side.right)
        if (outline.left.has(s))
          toLeft = Math.max(toLeft, x - outline.left.get(s)! + gap)
      // the side where it ends up nearest to the middle
      dx =
        Math.abs(toRight - reach[0]) <= Math.abs(toLeft - reach[1])
          ? toRight
          : -toLeft
      reach = dx > 0 ? [reach[0], dx] : [-dx, reach[1]]
    }
    placed.push({ block, dx })
    for (const [s, x] of side.left)
      outline.left.set(s, Math.min(outline.left.get(s) ?? Infinity, x + dx))
    for (const [s, x] of side.right)
      outline.right.set(s, Math.max(outline.right.get(s) ?? -Infinity, x + dx))
  }
  if (placed.length) {
    placed.sort((a, b) => a.dx - b.dx)
    const ends = [placed[0].dx, placed[placed.length - 1].dx]
    // Straight up into the main branch, or between two that are about as big.
    const main = order[0].n.n > n.n * 0.6
    const x = main ? 0 : (ends[0] + ends[1]) / 2
    cover(outline, step, bar - FORK, bar, ends[0] - 6, ends[1] + 6)
    for (const p of placed) p.dx -= x
    for (const side of [outline.left, outline.right])
      for (const [s, v] of side) side.set(s, v - x)
  }
  if (!n.fork) {
    const half = n.leaf ? SLOT : NAME
    cover(outline, step, y - n.r - 4, y + under(n), -half, half)
  }
  return { n, y, kids: placed, outline }
}

function arrange(root: TreeNode, height: number) {
  const photos: number[] = []
  ;(function visit(n: TreeNode) {
    n.r = nodeR(n)
    n.w = edgeW(n)
    if (n.leaf) photos.push(n.age)
    n.kids.forEach(visit)
  })(root)
  const step = Math.max(12, height / 1000) // outlines are compared in strips this high
  // The lowest a branch can part into these: right under the first circle on the way up.
  const foot = (kids: Block[]) =>
    Math.max(...kids.map((k) => k.y + under(k.n))) + FORK
  let scale: TimeScale,
    pushed = 0
  const build = (n: TreeNode, floor: number): Block[] => {
    if (n.fork) {
      const kids = n.kids.flatMap((k) => build(k, floor))
      const y = foot(kids)
      // No room for this fork above the group: its branches part at the group itself.
      return y > floor ? kids : [join(n, y, kids, step)]
    }
    const at = scale.y(n.age)
    const kids = n.kids.flatMap((k) => build(k, at - n.r - FORK))
    // Only gives way downwards where it would otherwise cover what grew from it.
    const y = kids.length ? Math.max(at, foot(kids) + n.r) : at
    pushed = Math.max(pushed, y - at)
    return [join(n, y, kids, step)]
  }
  // As much height for the photos as possible, but groups need enough to stay at their age.
  const attempt = (rest: number) => {
    scale = timeScale(photos, root.age, height, rest)
    pushed = 0
    const [block] = build(root, Infinity)
    return { scale, block, pushed }
  }
  let best = attempt(0.15)
  for (const rest of [0.22, 0.3, 0.38]) {
    if (best.pushed < height * 0.015) break
    const next = attempt(rest)
    if (next.pushed > best.pushed * 0.85) break // not worth the room
    best = next
  }
  const { block } = best
  const width =
    Math.max(...block.outline.right.values()) -
    Math.min(...block.outline.left.values())
  return { scale: best.scale, block, width }
}

const line = (x0: number, y0: number, x1: number, y1: number) => [
  ...[x0, y0, x0, y0],
  ...[x1, y1, x1, y1],
]

// Out of the parent, across, and then straight up to the end.
function route(p: Block, x: number, k: Block, kx: number) {
  const y0 = p.y - p.n.r,
    bar = y0 - BEND - 2,
    top = bar - BEND,
    dx = kx - x,
    side = Math.sign(dx)
  if (Math.abs(dx) < 1) return [line(x, y0, kx, k.y)]
  if (Math.abs(dx) < BEND * 2)
    return [[x, y0, x, bar, kx, bar, kx, top], line(kx, top, kx, k.y)]
  return [
    [x, y0, x, bar, x, bar, x + side * BEND, bar],
    line(x + side * BEND, bar, kx - side * BEND, bar),
    [kx - side * BEND, bar, kx, bar, kx, bar, kx, top],
    line(kx, top, kx, k.y),
  ]
}

// Places every circle by its age, today at the top. Returns the nodes parents first.
export function layoutTree(root: TreeNode, aspect: number) {
  // A taller tree has more room side by side: settle on the shape of the screen.
  let plan = arrange(root, 700)
  let short = 700,
    tall = plan.width / aspect
  for (let i = 0; i < 6 && tall > short * 1.05; i++) {
    const height = Math.sqrt(short * tall)
    plan = arrange(root, height)
    if (plan.width > aspect * plan.block.y) short = height
    else tall = height
  }
  const nodes: TreeNode[] = []
  ;(function keep(b: Block, x: number, depth: number) {
    const { n } = b
    Object.assign(n, { x, y: b.y, depth, kids: b.kids.map((k) => k.block.n) })
    nodes.push(n)
    for (const { block, dx } of b.kids) {
      block.n.parent = n
      block.n.path = route(b, x, block, x + dx)
      keep(block, x + dx, depth + (block.n.fork ? 0.3 : 1))
    }
  })(plan.block, 0, 0)
  // Zoomed out, a photo may grow into the free space around it.
  const circles = nodes.filter((n) => !n.fork).sort((a, b) => a.y - b.y)
  circles.forEach((n) => (n.room = MAX_ROOM))
  circles.forEach((a, i) => {
    for (let j = i + 1; j < circles.length; j++) {
      const b = circles[j]
      if (b.y - a.y > MAX_ROOM * 2) break
      const half = Math.hypot(a.x - b.x, a.y - b.y) / 2
      a.room = Math.min(a.room!, half)
      b.room = Math.min(b.room!, half)
    }
  })
  return {
    nodes: nodes.sort((a, b) => a.depth - b.depth),
    scale: plan.scale as TimeScale,
  }
}
