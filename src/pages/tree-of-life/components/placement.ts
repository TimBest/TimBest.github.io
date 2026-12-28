import { LEAF_R, SLOT } from './layout'
import { isMain, label, nameSize, PILL, shortLabel } from './labels'
import { FONT, FONT_SMALL } from './theme'
import type { TreeNode } from './types'

// Decides which names show at each zoom and where they sit. It looks at the whole tree and
// never at the screen, so names keep still while moving around. Zoom goes in steps: a name
// that shows at one step stays put at the next, and closer steps only add more names.

export type Box = [number, number, number, number]
export interface Name {
  key: string // same key, same look: used to fade names in and out
  n: TreeNode
  lines: string[]
  font: string // without the size
  size: number // px, or units of the tree for a name inside its disc
  inside: boolean
  pill: boolean // on a patch of the group's colour, laid over its disc
  // centre of the text: this far along the disc's radius, then this many px further
  ux: number
  uy: number
  ox: number
  oy: number
  w: number // half width and height in px
  h: number
  rank: number // 0 kingdom, 1 main group, 2 other group, 3 species
}
const CLOSE = 1.6 // every name that fits is placed by this zoom
export const GROW = 2 // from this zoom on, names grow along with the tree
const STEP = 2 ** (1 / 3)
const SPECIES_FROM = 0.3
const MESSY = 6 // a name across this many lines is better left out
const INSIDE_MIN = 0.78 // share of its normal size a name may shrink to, to fit in its disc
export const LEADING = 1.08

// Zoomed out, photos grow into the free space around them, to stay recognisable.
const SEEN = 9 // px
export const leafR = (n: TreeNode, k: number) =>
  Math.max(
    LEAF_R,
    Math.min(SEEN / k, Math.max(LEAF_R * 1.8, (n.room || 0) * 0.96))
  )
// The patch under a name is about as high as the disc, so that the two read as one shape.
export const pillHigh = (h: number, r: number) =>
  Math.max(h, Math.min(h * 2.2, r))
const radius = (n: TreeNode, k: number) => (n.leaf ? leafR(n, k) : n.r)

// Boxes and lines by the cells they touch.
const CELL = 220
class Cells<T> {
  private m = new Map<number, T[]>()
  private each(b: Box, f: (k: number) => boolean | void) {
    for (let i = Math.floor(b[0] / CELL); i <= Math.floor(b[2] / CELL); i++)
      for (let j = Math.floor(b[1] / CELL); j <= Math.floor(b[3] / CELL); j++)
        if (f(i * 100003 + j)) return true
    return false
  }
  add(b: Box, v: T) {
    this.each(b, (k) => {
      const a = this.m.get(k)
      if (a) a.push(v)
      else this.m.set(k, [v])
    })
  }
  some(b: Box, f: (v: T) => boolean) {
    return this.each(b, (k) => !!this.m.get(k)?.some(f))
  }
}

// Does the line pass through the box?
type Line = [number, number, number, number]
function crosses([ax, ay, bx, by]: Line, box: Box) {
  let t0 = 0,
    t1 = 1
  for (const [p, d, lo, hi] of [
    [ax, bx - ax, box[0], box[2]],
    [ay, by - ay, box[1], box[3]],
  ]) {
    if (!d) {
      if (p < lo || p > hi) return false
      continue
    }
    const u = (lo - p) / d,
      v = (hi - p) / d
    t0 = Math.max(t0, Math.min(u, v))
    t1 = Math.min(t1, Math.max(u, v))
  }
  return t0 < t1
}

// Directions to try around a disc, best first: [along x, along y] of both disc and text.
const AROUND = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
  [0.5, 1],
  [-0.5, 1],
  [0.5, -1],
  [-0.5, -1],
  [1, 0.6],
  [-1, 0.6],
  [1, -0.6],
  [-1, -0.6],
]

export function placeNames(
  cx: CanvasRenderingContext2D,
  nodes: TreeNode[],
  root: TreeNode,
  fitK: number,
  frame: Box, // what the fitted tree has room for; names stay inside it
  phone: boolean
) {
  const discs = new Cells<TreeNode>(),
    links = new Cells<[TreeNode, Line]>()
  for (const n of nodes) {
    if (!n.fork) {
      const r = n.leaf ? leafR(n, 1e-9) : n.r
      discs.add([n.x - r, n.y - r, n.x + r, n.y + r], n)
    }
    // every stretch of a branch is straight, but for its short bends
    for (const [x0, y0, , , , , x1, y1] of n.path || [])
      links.add(
        [
          Math.min(x0, x1),
          Math.min(y0, y1),
          Math.max(x0, x1),
          Math.max(y0, y1),
        ],
        [n, [x0, y0, x1, y1]]
      )
  }
  const rank = (n: TreeNode) =>
    n.leaf ? 3 : n.lvl === 70 || n === root ? 0 : isMain(n, root) ? 1 : 2
  const order = nodes
    .filter((n) => !n.fork)
    .map((n) => ({ n, rank: rank(n) }))
    .sort(
      (a, b) =>
        a.rank - b.rank || b.n.n - a.n.n || (b.n.obs || 0) - (a.n.obs || 0)
    )

  const measure = (font: string, lines: string[]) => {
    cx.font = font.replace('$', '100')
    return Math.max(...lines.map((l) => cx.measureText(l).width)) / 100
  }
  const wrap = (font: string, text: string, width: number) => {
    cx.font = font.replace('$', '100')
    const out: string[] = []
    for (const w of text.split(/\s+/)) {
      const t = out.length ? out[out.length - 1] + ' ' + w : ''
      if (t && cx.measureText(t).width / 100 <= width) out[out.length - 1] = t
      else out.push(w)
    }
    return out
  }
  // The largest way to write a name within a disc of radius 1.
  const fits = new Map<TreeNode, { size: number; lines: string[] }>()
  const fitInside = (n: TreeNode) => {
    let best = fits.get(n)
    if (best) return best
    best = { size: 0, lines: [] }
    const font = `600 $px ${FONT}`
    for (const width of [3, 4, 5, 6, 8, 99]) {
      const lines = wrap(font, shortLabel(n), width),
        w = measure(font, lines) / 2,
        h = (lines.length * LEADING) / 2,
        size = Math.min(0.68, 0.9 / Math.hypot(w, h * 0.86))
      if (size > best.size) best = { size, lines }
    }
    fits.set(n, best)
    return best
  }

  type Placed = [Box, Name]
  // At both ends of a step, so it holds in between too.
  const make = (step: number, before: Name[] | null) => {
    const k = fitK * STEP ** step,
      ks = [k, k * STEP],
      taken = [new Cells<Placed>(), new Cells<Placed>()],
      out: Name[] = [],
      done = new Set<TreeNode>(),
      speciesSize = k >= 1.1 ? 12.5 : 11
    const boxAt = (c: Name, z: number): Box => {
      const x = c.n.x + c.ux * radius(c.n, z) + c.ox / z,
        y = c.n.y + c.uy * radius(c.n, z) + c.oy / z,
        // its rounded ends leave the corners free
        h = (c.pill ? (c.h + pillHigh(c.h, c.n.r * z)) / 2 : c.h) / z
      return [x - c.w / z, y - h, x + c.w / z, y + h]
    }
    const clear = (c: Name) =>
      ks.every((z, i) => {
        const b = boxAt(c, z),
          gap = 1.5 / z
        if (
          !step &&
          !i &&
          (b[0] < frame[0] ||
            b[1] < frame[1] ||
            b[2] > frame[2] ||
            b[3] > frame[3])
        )
          return false
        const hit = (n: TreeNode) => {
          const r = radius(n, z),
            near = (x: number, y: number, reach: number) =>
              Math.hypot(
                Math.max(b[0] - x, 0, x - b[2]),
                Math.max(b[1] - y, 0, y - b[3])
              ) <
              reach + gap
          return (
            (n !== c.n && near(n.x, n.y, r)) ||
            // the flag on the photo's corner
            (!!n.status && near(n.x + r * 0.74, n.y - r * 0.74, r * 0.4))
          )
        }
        return (
          !discs.some(b, hit) &&
          !taken[i].some(
            b,
            ([o]) =>
              o[0] < b[2] + gap &&
              o[2] > b[0] - gap &&
              o[1] < b[3] &&
              o[3] > b[1]
          )
        )
      })
    const take = (c: Name) => {
      out.push(c)
      done.add(c.n)
      if (!c.inside)
        ks.forEach((z, i) => {
          const b = boxAt(c, z)
          taken[i].add(b, [b, c])
        })
    }
    const inside = (n: TreeNode, rk: number): Name | null => {
      const f = fitInside(n)
      const least = Math.max(11, nameSize(n, root, phone) * INSIDE_MIN)
      if (f.size * n.r * k < least) return null
      return {
        key: `${n.id} in ${f.lines.join('/')}`,
        n,
        lines: f.lines,
        font: `600 $px ${FONT}`,
        size: f.size * n.r,
        inside: true,
        pill: false,
        ux: 0,
        uy: 0,
        ox: 0,
        oy: 0,
        w: 0,
        h: 0,
        rank: rk,
      }
    }
    // A main group's name lies across its own disc, where it can't be taken for another's.
    // Smaller groups do the same when there is no room beside them.
    const pill = (n: TreeNode, rk: number) => {
      const font = `600 $px ${FONT}`,
        full = nameSize(n, root, phone)
      for (const [size, width] of [
        [full, 99],
        [full, 5],
        [Math.max(11, full * 0.8), 99],
        [Math.max(11, full * 0.8), 5],
      ]) {
        const lines = wrap(font, shortLabel(n), width),
          c: Name = {
            key: `${n.id} on ${lines.join('/')} ${size}`,
            n,
            lines,
            font,
            size,
            inside: false,
            pill: true,
            ux: 0,
            uy: 0,
            ox: 0,
            oy: 0,
            w: (measure(font, lines) * size) / 2 + PILL.x,
            h: (lines.length * size * LEADING) / 2 + PILL.y,
            rank: rk,
          }
        if (clear(c)) return c
      }
      return null
    }
    const outside = (n: TreeNode, rk: number) => {
      const species = rk === 3,
        size = species ? speciesSize : nameSize(n, root, phone),
        font = species ? `500 $px ${FONT_SMALL}` : `600 $px ${FONT}`,
        text = species ? label(n) : shortLabel(n),
        forms = species
          ? [wrap(font, text, speciesSize > 12 ? 9.5 : 7.5)]
          : [wrap(font, text, 99), wrap(font, text, 5)]
      if (forms[1]?.length === 1) forms.pop()
      if (species && forms[0].length > 3) return null
      let best: Name | null = null,
        least = MESSY
      forms.forEach((lines, f) => {
        const w = (measure(font, lines) * size) / 2 + 1.5,
          h = (lines.length * size * LEADING) / 2
        for (const [g, gap] of (species
          ? [3]
          : rk < 2
            ? [2, 10, 20]
            : [2, 9]
        ).entries())
          for (const [i, [ax, ay]] of (species
            ? AROUND.slice(0, 2)
            : AROUND
          ).entries()) {
            const base = i * 0.25 + g * 2.5 + f * 1.5
            if (base >= least) continue
            const len = Math.hypot(ax, ay),
              c: Name = {
                key: `${n.id} ${i}.${g} ${lines.join('/')} ${size}`,
                n,
                lines,
                font,
                size,
                inside: false,
                pill: false,
                ux: ax / len,
                uy: ay / len,
                ox: (ax / len) * gap + ax * w,
                oy: (ay / len) * gap + ay * h,
                w,
                h,
                rank: rk,
              }
            // beside a line is better than on it
            const b = boxAt(c, k),
              seen = new Set<TreeNode>()
            let cost = base
            links.some(b, ([m, line]) => {
              if (!seen.has(m) && crosses(line, b)) {
                seen.add(m)
                cost += 1 + Math.min(2, m.w * k)
              }
              return cost >= least
            })
            if (cost < least && clear(c)) {
              least = cost
              best = c
            }
          }
      })
      return best
    }
    const wanted = (n: TreeNode, rk: number) =>
      rk < 2 ||
      (rk === 2
        ? Math.sqrt(n.n) * SLOT * 2 * k > 16 // the group covers enough of the screen
        : k >= SPECIES_FROM)
    // names already there keep their place, so the first pass is for them
    const kept = new Map(before?.map((c) => [c.n, c]))
    for (const pass of [0, 1])
      for (const { n, rank: rk } of order) {
        if (done.has(n) || !wanted(n, rk) || (step < 0 && !kept.has(n)))
          continue
        const own = !n.leaf && inside(n, rk)
        if (own) {
          take(own)
          continue
        }
        if (!pass) {
          const c = kept.get(n)
          // a species name is set anew once, when there is room for a larger size
          if (c && !c.inside && (!n.leaf || c.size === speciesSize) && clear(c))
            take(c)
        } else {
          const c =
            rk < 2
              ? pill(n, rk) || outside(n, rk)
              : outside(n, rk) || (rk === 2 ? pill(n, rk) : null)
          if (c) take(c)
        }
      }
    return out
  }

  // Worked out from the fitted view, one step at a time, when first needed.
  const steps = new Map<number, Name[]>()
  const last = Math.ceil(Math.log(CLOSE / fitK) / Math.log(STEP))
  const at = (i: number): Name[] => {
    let s = steps.get(i)
    if (!s) {
      s = make(i, i ? at(i > 0 ? i - 1 : i + 1) : null)
      steps.set(i, s)
    }
    return s
  }
  return (k: number) =>
    at(
      Math.max(
        -3,
        Math.min(
          Math.max(0, last),
          Math.floor(Math.log(k / fitK) / Math.log(STEP) + 0.001)
        )
      )
    )
}
