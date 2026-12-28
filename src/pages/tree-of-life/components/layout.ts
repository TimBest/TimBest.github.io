import { sleep } from './inaturalist'
import { isMain, nameSize, PILL, shortLabel } from './labels'
import { PHONE } from './theme'
import type { TreeNode } from './types'

export const LEAF_R = 38
export const SLOT = 61 // photo plus room for its label
const FLOOR = 130 // how far below the root's middle anything may reach
const PULL = 0.8 // towards the middle, against 0.7 and up along each branch

type Disc = [number, number, number, TreeNode?]
interface Part {
  k: TreeNode
  d: Disc[]
  kids: Part[]
  ext: number // reach from its own node
  size?: number // only for the root: how large the whole drawing is on this screen
}
interface Shape {
  aspect: number // width over height of the free part of the screen
  room: Map<TreeNode, number> // radius kept free around groups whose name always shows
  middle: boolean // branches leave the root in all directions, not just upwards
}
const ROOT_TRIES = 10
type Visit = (cell: number) => boolean
type Edit = (cell: number, item: number) => void

/* ---------- layout: every subtree is a rigid clump of discs, packed bottom-up ---------- */
const CELL = 130
class Grid {
  private m = new Map<number, number[][]>()
  add(x: number, y: number, r: number) {
    // indexed by every cell the disc touches
    const o = [x, y, r]
    for (
      let i = Math.floor((x - r) / CELL);
      i <= Math.floor((x + r) / CELL);
      i++
    )
      for (
        let j = Math.floor((y - r) / CELL);
        j <= Math.floor((y + r) / CELL);
        j++
      ) {
        const k = i * 100003 + j
        const a = this.m.get(k)
        a ? a.push(o) : this.m.set(k, [o])
      }
  }
  hit(x: number, y: number, r: number) {
    for (
      let i = Math.floor((x - r) / CELL);
      i <= Math.floor((x + r) / CELL);
      i++
    )
      for (
        let j = Math.floor((y - r) / CELL);
        j <= Math.floor((y + r) / CELL);
        j++
      ) {
        const a = this.m.get(i * 100003 + j)
        if (!a) continue
        for (const o of a) {
          const dx = o[0] - x,
            dy = o[1] - y,
            s = o[2] + r
          if (dx * dx + dy * dy < s * s) return true
        }
      }
    return false
  }
}
// Room a group takes up: its disc and, for a main group, its name beside it.
const reach = (n: TreeNode, s: Shape) =>
  n.leaf ? SLOT : Math.max(nodeR(n), s.room.get(n) || 0)
const edgeW = (n: TreeNode) => (n.leaf ? 2.5 : 3 + 1.9 * Math.log2(n.n + 1))
function nodeR(n: TreeNode) {
  if (n.leaf) return LEAF_R
  if (n.top) return 95
  return n.lvl === 70 ? 66 + 7.5 * Math.log2(n.n) : 32 + 6.5 * Math.log2(n.n)
}
// Discs [x,y,r,node?] around the node at 0,0; the way to the parent is +y and stays clear.
function pack(n: TreeNode, shape: Shape): Part {
  n.r = nodeR(n)
  if (n.leaf) return { k: n, d: [[0, 0, SLOT, n]], kids: [], ext: SLOT }
  const parts = n.kids.map((k) => pack(k, shape))
  return cluster(n, parts, shape)
}
// Where the largest branch goes decides how well the rest fits the screen: try a few ways.
async function packRoot(root: TreeNode, shape: Shape) {
  root.r = nodeR(root)
  const parts: Part[] = []
  for (const k of root.kids) {
    parts.push(pack(k, shape))
    await sleep(0)
  }
  const found: Part[] = []
  let spent = 0
  for (let i = 0; i < ROOT_TRIES && (!found.length || spent < 700); i++) {
    const t = performance.now()
    found.push(cluster(root, parts, shape, i))
    spent += performance.now() - t
    await sleep(0)
  }
  return found.sort((a, b) => a.size! - b.size!)
}
function settle(p: Part) {
  p.k.kids = p.kids.map((c) => c.k)
  for (const c of p.kids) {
    c.k.parent = p.k
    settle(c)
  }
}
// Many branches: each gets its own slice of the circle, just far enough out to fit.
function fan(n: TreeNode, parts: Part[], shape: Shape): Part {
  const OPEN = 5, // radians; the rest is left free for the way to the parent
    own = reach(n, shape)
  // How far a branch reaches to either side, seen from here, with its node at distance D.
  const slice = (p: Part, D: number) => {
    let left = 0,
      right = 0
    for (const [x, y, r] of p.d) {
      const far = Math.hypot(x, D - y),
        s = r + 5
      if (far - s < own + 7) return null
      const mid = Math.atan2(x, D - y),
        half = Math.asin(s / far)
      left = Math.max(left, half - mid)
      right = Math.max(right, half + mid)
    }
    return { p, D, left, right }
  }
  const at = (p: Part, D: number) => {
    for (let d = Math.max(D, n.r + p.k.r + 14); ; d = d * 1.03 + 2) {
      const s = slice(p, d)
      if (s) return s
    }
  }
  const row: Part[] = [] // largest in the middle, smallest beside the way to the parent
  parts
    .slice()
    .sort((a, b) => b.ext - a.ext)
    .forEach((p, i) => (i % 2 ? row.push(p) : row.unshift(p)))
  let D = n.r,
    slices = row.map((p) => at(p, D)),
    free = 0
  for (;;) {
    free = OPEN - slices.reduce((s, c) => s + c.left + c.right, 0)
    if (free >= 0) break
    D = D * 1.05 + 2
    slices = row.map((p) => at(p, D))
  }
  const out: Disc[] = [[0, 0, own + 5, n]],
    gap = free / row.length
  let a = -Math.PI / 2 - OPEN / 2
  for (const { p, D: far, left, right } of slices) {
    a += left + gap / 2
    const cx = Math.cos(a),
      cy = Math.sin(a),
      w = edgeW(p.k) / 2 + 5
    a += right + gap / 2
    for (const o of p.d)
      out.push([
        cx * far - o[0] * cy - o[1] * cx,
        cy * far + o[0] * cx - o[1] * cy,
        o[2],
        o[3],
      ])
    for (let t = n.r + 4; t < far - p.k.r; t += w * 1.6)
      out.push([cx * t, cy * t, w])
  }
  const ext = out.reduce(
    (m, o) => Math.max(m, Math.hypot(o[0], o[1]) + o[2]),
    0
  )
  return { k: n, d: out, kids: row, ext }
}
function cluster(n: TreeNode, parts: Part[], shape: Shape, attempt = 0): Part {
  const { aspect, middle } = shape,
    isRoot = !!n.top,
    own = reach(n, shape)
  if (!isRoot && parts.length > 7) return fan(n, parts, shape)
  parts = parts.slice().sort((a, b) => b.ext - a.ext)
  const angles: number[] = [],
    A = 28
  for (let i = 0; i < A; i++) {
    const a = (i / A) * 2 * Math.PI
    if (isRoot ? middle || Math.sin(a) < 0.12 : Math.sin(a) < 0.8)
      angles.push(a)
  }
  // evenly spread over the angles, the first attempt leaves the choice open
  const first =
    isRoot && attempt
      ? [angles[Math.floor((attempt * angles.length) / ROOT_TRIES)]]
      : angles
  for (let spread = 1; ; spread *= 1.22) {
    const out: Disc[] = [[0, 0, own + 5, n]],
      g = new Grid()
    g.add(0, 0, own + 5)
    let box = [-n.r, -n.r, n.r, n.r],
      ok = true
    for (const p of parts) {
      let best: {
        score: number
        X: number
        Y: number
        cx: number
        cy: number
        D: number
        box: number[]
      } | null = null
      const kr = nodeR(p.k),
        base =
          (own + reach(p.k, shape) + 14) * (1 + (spread - 1) * 0.5) +
          (p.k.leaf ? 0 : (spread - 1) * 0.5 * p.ext)
      const step = Math.max(14, p.ext / 16),
        half = edgeW(p.k) / 2 + 5
      for (const a of p === parts[0] ? first : angles) {
        const cx = Math.cos(a),
          cy = Math.sin(a),
          maxD = base + p.ext * 2.2 + 900
        search: for (let D = base; D < maxD; D += step) {
          if (best && D * 0.35 > best.score) break
          const X = cx * D,
            Y = cy * D
          // the link itself; once blocked near the node this direction is dead
          for (let t = n.r + 12; t < D - kr; t += half * 1.6) {
            const ex = cx * t,
              ey = cy * t
            if (t > own + half + 6 && g.hit(ex, ey, half)) break search
          }
          let x0 = box[0],
            y0 = box[1],
            x1 = box[2],
            y1 = box[3],
            bad = false
          for (const o of p.d) {
            // rotate so the child's +y points back at us
            const x = X - o[0] * cy - o[1] * cx,
              y = Y + o[0] * cx - o[1] * cy,
              r = o[2]
            if (
              isRoot
                ? !middle && y + r > 260
                : y > 0 && Math.abs(x) - r < 16 + y * 0.1
            ) {
              bad = true
              break
            }
            if (g.hit(x, y, r)) {
              bad = true
              break
            }
            if (x - r < x0) x0 = x - r
            if (y - r < y0) y0 = y - r
            if (x + r > x1) x1 = x + r
            if (y + r > y1) y1 = y + r
          }
          if (bad) continue
          const w = x1 - x0,
            h = y1 - y0
          const score = isRoot
            ? Math.max(w / aspect, h) + 0.15 * D
            : Math.hypot(w, h) * 0.75 + Math.max(0, y1) * 0.5 + D * 0.35
          if (!best || score < best.score)
            best = { score, X, Y, cx, cy, D, box: [x0, y0, x1, y1] }
          break
        }
      }
      if (!best) {
        ok = false
        break
      }
      box = best.box
      for (const o of p.d) {
        const q: Disc = [
          best.X - o[0] * best.cy - o[1] * best.cx,
          best.Y + o[0] * best.cx - o[1] * best.cy,
          o[2],
          o[3],
        ]
        out.push(q)
        g.add(q[0], q[1], q[2])
      }
      for (let t = n.r + 4; t < best.D - kr; t += half * 1.6) {
        out.push([best.cx * t, best.cy * t, half])
        g.add(best.cx * t, best.cy * t, half)
      }
    }
    if (ok || spread > (attempt ? 3 : 60))
      return {
        k: n,
        d: out,
        kids: parts,
        size: ok
          ? Math.max((box[2] - box[0]) / aspect, box[3] - box[1])
          : Infinity,
        ext: out.reduce(
          (m, o) => Math.max(m, Math.hypot(o[0], o[1]) + o[2]),
          0
        ),
      }
  }
}

// Pull everything inward one node at a time. A move is kept only if it causes no overlap and no crossing.
async function compact(
  ns: TreeNode[],
  budget: number,
  seed: number,
  { aspect, room, middle }: Shape
) {
  const N = ns.length,
    C = 160,
    X = new Float64Array(N),
    Y = new Float64Array(N),
    R = new Float64Array(N),
    P = new Int32Array(N),
    K: number[][] = ns.map(() => []),
    HW = new Float64Array(N),
    LF = ns.map((n) => !!n.leaf)
  const at = new Map(ns.map((n, i) => [n, i]))
  let area = 0
  ns.forEach((n, i) => {
    X[i] = n.x
    Y[i] = n.y
    R[i] = n.leaf ? SLOT : Math.max(n.r + 6, room.get(n) || 0)
    HW[i] = edgeW(n) / 2 + 5
    P[i] = n.parent ? at.get(n.parent)! : -1
    if (P[i] >= 0) K[P[i]].push(i)
    area += Math.PI * R[i] ** 2
  })
  const floor = middle ? Infinity : FLOOR,
    cy = middle
      ? (Math.min(...Y) + Math.max(...Y)) / 2
      : -Math.sqrt(area / 0.5 / aspect) / 2
  const cells = new Map<number, number[]>(),
    key = (i: number, j: number) => i * 100003 + j
  const put = (k: number, v: number) => {
    const a = cells.get(k)
    a ? a.push(v) : cells.set(k, [v])
  }
  const cut = (k: number, v: number) => {
    const a = cells.get(k)!,
      i = a.indexOf(v)
    a[i] = a[a.length - 1]
    a.pop()
  }
  const disc = (x: number, y: number, r: number, f: Visit) => {
    const j1 = Math.floor((y + r) / C),
      i1 = Math.floor((x + r) / C)
    for (let i = Math.floor((x - r) / C); i <= i1; i++)
      for (let j = Math.floor((y - r) / C); j <= j1; j++)
        if (f(key(i, j))) return true
    return false
  }
  const line = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    w: number,
    f: Visit
  ) => {
    // every cell the thick segment could touch
    const a0 = Math.floor((Math.min(x0, x1) - w) / C),
      a1 = Math.floor((Math.max(x0, x1) + w) / C)
    for (let i = a0; i <= a1; i++) {
      let lo = Math.min(y0, y1),
        hi = Math.max(y0, y1)
      const dx = x1 - x0
      if (Math.abs(dx) > 1) {
        const s = (y1 - y0) / dx,
          xa = Math.max(Math.min(x0, x1), i * C - w),
          xb = Math.min(Math.max(x0, x1), i * C + C + w),
          ya = y0 + (xa - x0) * s,
          yb = y0 + (xb - x0) * s
        lo = Math.max(lo, Math.min(ya, yb))
        hi = Math.min(hi, Math.max(ya, yb))
      }
      for (let j = Math.floor((lo - w) / C); j <= Math.floor((hi + w) / C); j++)
        if (f(key(i, j))) return true
    }
    return false
  }
  const eachDiscCell = (i: number, f: Edit) => {
    disc(X[i], Y[i], R[i], (k) => {
      f(k, i)
      return false
    })
  }
  const eachLinkCell = (i: number, f: Edit) => {
    if (P[i] >= 0)
      line(X[i], Y[i], X[P[i]], Y[P[i]], HW[i], (k) => {
        f(k, i + N)
        return false
      })
  }
  for (let i = 0; i < N; i++) {
    eachDiscCell(i, put)
    eachLinkCell(i, put)
  }
  const pd = (
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number
  ) => {
    const dx = bx - ax,
      dy = by - ay,
      t = Math.max(
        0,
        Math.min(
          1,
          ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)
        )
      )
    return Math.hypot(px - ax - t * dx, py - ay - t * dy)
  }
  const side = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    qx: number,
    qy: number
  ) => (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)
  const discBad = (n: number, x: number, y: number) =>
    disc(x, y, R[n], (k) => {
      const a = cells.get(k)
      if (a)
        for (const v of a) {
          if (v < N) {
            if (v !== n && Math.hypot(X[v] - x, Y[v] - y) < R[n] + R[v])
              return true
          } else {
            const e = v - N,
              p = P[e]
            if (
              e !== n &&
              p !== n &&
              pd(x, y, X[e], Y[e], X[p], Y[p]) < R[n] + HW[e]
            )
              return true
          }
        }
      return false
    })
  // edge e runs from the moving node n (at x,y) to fixed node o
  const edgeBad = (e: number, n: number, x: number, y: number, o: number) => {
    const ox = X[o],
      oy = Y[o],
      w = HW[e]
    return line(x, y, ox, oy, w, (k) => {
      const a = cells.get(k)
      if (a)
        for (const v of a) {
          if (v < N) {
            if (v !== n && v !== o && pd(X[v], Y[v], x, y, ox, oy) < R[v] + w)
              return true
          } else {
            const f = v - N,
              p = P[f]
            if (f === e || f === n || p === n || f === o || p === o) continue
            const ax = X[f],
              ay = Y[f],
              bx = X[p],
              by = Y[p]
            if (
              side(x, y, ox, oy, ax, ay) * side(x, y, ox, oy, bx, by) <= 0 &&
              side(ax, ay, bx, by, x, y) * side(ax, ay, bx, by, ox, oy) <= 0
            )
              return true
            if (
              Math.min(
                pd(x, y, ax, ay, bx, by),
                pd(ox, oy, ax, ay, bx, by),
                pd(ax, ay, x, y, ox, oy),
                pd(bx, by, x, y, ox, oy)
              ) <
              w + HW[f]
            )
              return true
          }
        }
      return false
    })
  }
  // Distance from the middle, stretched to the shape of the screen, and a bit more on a wide
  // one, where height is what limits the size. Never steeper than 1, so it can't tear groups
  // away from their parents.
  const mid = (x: number, y: number) =>
    Math.hypot(
      x * Math.min(1, aspect ** -1.3),
      (y - cy) * Math.min(1, aspect ** 0.8)
    )
  const cost = (n: number, x: number, y: number) => {
    let c = PULL * mid(x, y)
    if (P[n] >= 0)
      c += (LF[n] ? 1.6 : 0.7) * Math.hypot(x - X[P[n]], y - Y[P[n]])
    for (const k of K[n])
      c +=
        (LF[k] ? 1.2 / Math.sqrt(K[n].length) : 0.7) *
        Math.hypot(x - X[k], y - Y[k])
    return c
  }
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const order = [...ns.keys()]
    .filter((i) => P[i] >= 0)
    .sort((a, b) => Math.hypot(X[a], Y[a] - cy) - Math.hypot(X[b], Y[b] - cy))
  // Whole branches move too: slide or turn a node together with everything it carries.
  const tin = new Int32Array(N),
    tout = new Int32Array(N),
    tour: number[] = []
  ;(function f(i: number) {
    tin[i] = tour.length
    tour.push(i)
    K[i].forEach(f)
    tout[i] = tour.length
  })(P.indexOf(-1))
  const touches = (
    e: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    w: number,
    n: number,
    inside: boolean
  ) =>
    line(ax, ay, bx, by, w, (k) => {
      const a = cells.get(k)
      if (a)
        for (const v of a) {
          const f = v < N ? v : v - N
          if ((tin[f] >= tin[n] && tin[f] < tout[n]) !== inside) continue
          if (v < N) {
            if (e === n && (f === n || f === P[n])) continue
            if (pd(X[f], Y[f], ax, ay, bx, by) < R[f] + w) return true
            continue
          }
          if (f === e || f === n) continue
          const p = P[f]
          if (e === n && (inside ? p === n : p === P[n] || f === P[n])) continue
          const cx = X[f],
            cy = Y[f],
            dx = X[p],
            dy = Y[p]
          if (
            side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) <= 0 &&
            side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) <= 0
          )
            return true
          if (
            Math.min(
              pd(ax, ay, cx, cy, dx, dy),
              pd(bx, by, cx, cy, dx, dy),
              pd(cx, cy, ax, ay, bx, by),
              pd(dx, dy, ax, ay, bx, by)
            ) <
            w + HW[f]
          )
            return true
        }
      return false
    })
  const NX = new Float64Array(N),
    NY = new Float64Array(N)
  const moveBranch = (n: number, dx: number, dy: number, phi: number) => {
    const ox = X[n],
      oy = Y[n],
      c = Math.cos(phi),
      s = Math.sin(phi),
      p = P[n],
      a = tin[n],
      b = tout[n],
      nx = ox + dx,
      ny = oy + dy
    let gain =
      0.7 *
      (b - a) ** 0.5 *
      2 *
      (Math.hypot(ox - X[p], oy - Y[p]) - Math.hypot(nx - X[p], ny - Y[p]))
    for (let q = a; q < b; q++) {
      const i = tour[q],
        ux = X[i] - ox,
        uy = Y[i] - oy
      NX[i] = nx + ux * c - uy * s
      NY[i] = ny + ux * s + uy * c
      if (NY[i] + R[i] > floor) return 0
      gain += mid(X[i], Y[i]) - mid(NX[i], NY[i])
    }
    if (gain <= 0.5) return 0
    const px = X[p] - nx,
      py = Y[p] - ny
    if (
      touches(n, nx, ny, X[p], Y[p], HW[n], n, false) ||
      touches(
        n,
        ox,
        oy,
        ox + px * c + py * s,
        oy - px * s + py * c,
        HW[n],
        n,
        true
      )
    )
      return 0
    for (let q = b; q-- > a; ) {
      const i = tour[q],
        x = NX[i],
        y = NY[i]
      if (
        disc(x, y, R[i], (k) => {
          const l = cells.get(k)
          if (l)
            for (const v of l) {
              const f = v < N ? v : v - N
              if (tin[f] >= a && tin[f] < b) continue
              if (v < N) {
                if (Math.hypot(X[f] - x, Y[f] - y) < R[i] + R[f]) return true
              } else if (pd(x, y, X[f], Y[f], X[P[f]], Y[P[f]]) < R[i] + HW[f])
                return true
            }
          return false
        })
      )
        return 0
      if (i !== n && touches(i, x, y, NX[P[i]], NY[P[i]], HW[i], n, false))
        return 0
    }
    for (let q = a; q < b; q++) {
      const i = tour[q]
      eachDiscCell(i, cut)
      eachLinkCell(i, cut)
    }
    for (let q = a; q < b; q++) {
      const i = tour[q]
      X[i] = NX[i]
      Y[i] = NY[i]
    }
    for (let q = a; q < b; q++) {
      const i = tour[q]
      eachDiscCell(i, put)
      eachLinkCell(i, put)
    }
    return gain
  }
  const big = order.filter((i) => K[i].length)
  let spent = 0,
    t0 = performance.now(),
    sweeps = 0
  for (let quiet = 0; quiet < 25 && sweeps < 2500; sweeps++) {
    let gain = 0
    for (const n of order) {
      const x = X[n],
        y = Y[n],
        c0 = cost(n, x, y)
      // downhill direction, measured numerically
      const gx = cost(n, x + 1, y) - c0,
        gy = cost(n, x, y + 1) - c0,
        base = Math.atan2(-gy, -gx)
      for (let t = 0; t < 3; t++) {
        const a = base + (rnd() - 0.5) * (t ? 2.8 : 0.5),
          s = (LF[n] ? 130 : 170) * rnd() ** 2 + 2,
          qx = x + Math.cos(a) * s,
          qy = y + Math.sin(a) * s
        if (qy + R[n] > floor) continue
        const c = cost(n, qx, qy)
        if (c >= c0 - 0.2 || discBad(n, qx, qy)) continue
        if (
          edgeBad(n, n, qx, qy, P[n]) ||
          K[n].some((k) => edgeBad(k, n, qx, qy, k))
        )
          continue
        eachDiscCell(n, cut)
        eachLinkCell(n, cut)
        for (const k of K[n]) eachLinkCell(k, cut)
        X[n] = qx
        Y[n] = qy
        eachDiscCell(n, put)
        eachLinkCell(n, put)
        for (const k of K[n]) eachLinkCell(k, put)
        gain += c0 - c
        break
      }
    }
    for (const n of big)
      for (let t = 0; t < 3; t++) {
        const x = X[n],
          y = Y[n],
          len = Math.hypot(X[P[n]] - x, Y[P[n]] - y),
          toC = Math.atan2(cy - y, -x),
          toP = Math.atan2(Y[P[n]] - y, X[P[n]] - x),
          s = len * 0.9 * rnd() ** 2 + 3
        const a = (rnd() < 0.5 ? toC : toP) + (rnd() - 0.5) * 2,
          g = moveBranch(
            n,
            Math.cos(a) * s,
            Math.sin(a) * s,
            rnd() < 0.4 ? 0 : (rnd() - 0.5) * 2.4 * rnd()
          )
        if (g) {
          gain += g
          break
        }
      }
    quiet = gain / N < 0.1 ? quiet + 1 : 0
    if (performance.now() - t0 > 40) {
      spent += performance.now() - t0
      if (spent > budget) break
      await sleep(0)
      t0 = performance.now()
    }
  }
  let len = 0,
    b = [1e9, 1e9, -1e9, -1e9]
  for (let i = 0; i < N; i++) {
    if (P[i] >= 0) len += Math.hypot(X[i] - X[P[i]], Y[i] - Y[P[i]])
    b = [
      Math.min(b[0], X[i] - R[i]),
      Math.min(b[1], Y[i] - R[i]),
      Math.max(b[2], X[i] + R[i]),
      Math.max(b[3], Y[i] + R[i]),
    ]
  }
  return {
    sweeps,
    spent,
    X,
    Y,
    score: len ** 0.35 * Math.max((b[2] - b[0]) / aspect, b[3] - b[1]),
  }
}

// Main groups keep room for their name, so it always finds a place on the fitted tree. On a
// small screen that would take over, so past a point only kingdoms get it.
function nameRoom(root: TreeNode) {
  const groups: TreeNode[] = []
  let area = 0
  ;(function f(n: TreeNode) {
    area += Math.PI * (n.leaf ? SLOT : nodeR(n)) ** 2
    if (!n.leaf && isMain(n, root)) groups.push(n)
    n.kids.forEach(f)
  })(root)
  const high = (n: TreeNode) => (n.lvl === 70 ? 1 : 0)
  groups.sort((a, b) => high(b) - high(a) || b.n - a.n)
  // about how many units one pixel will cover once the tree fills the screen; large trees
  // end up looser
  const phone = innerWidth <= PHONE,
    full = (phone ? 0.16 : 0.2) * Math.min(1, (300 / root.n) ** 0.4),
    unit = Math.sqrt(area / full / (innerWidth * innerHeight * 0.75)),
    room = new Map<TreeNode, number>()
  let left = area * 0.7
  for (const n of groups) {
    const size = nameSize(n, root, phone) * (phone ? 0.85 : 1),
      text = shortLabel(n),
      half = Math.ceil(text.length / 2),
      // on one line, or on two if that takes less
      wide =
        Math.min(
          ...[text.length, Math.max(half, text.indexOf(' ', half - 3))].map(
            (chars, i) =>
              i && !text.includes(' ')
                ? Infinity
                : Math.hypot(
                    chars * size * 0.21 + PILL.x,
                    (i + 1) * size * 0.54 + PILL.y
                  )
          )
        ) * unit,
      r = nodeR(n)
    const extra = Math.PI * Math.max(0, wide ** 2 - r ** 2)
    if (extra > left && !high(n)) continue
    left -= extra
    room.set(n, wide)
  }
  return room
}

// Places every node; returns them parents first, or null if cancelled along the way.
export async function layoutTree(
  root: TreeNode,
  aspect: number,
  cancelled: () => boolean
) {
  // On a tall screen the root sits in the middle: with everything above it, the tree
  // would need long links past whole branches and end up a third smaller.
  const shape: Shape = { aspect, room: nameRoom(root), middle: aspect < 0.9 }
  const packed = await packRoot(root, shape)
  if (cancelled()) return null
  settle(packed[0])
  const nodes: TreeNode[] = []
  ;(function f(n: TreeNode) {
    nodes.push(n)
    n.kids.forEach(f)
  })(root)
  let best: Awaited<ReturnType<typeof compact>> | null = null // several attempts, tightest wins; big trees only get time for one
  for (let s = 11, used = 0; s < 20 && used < 3000; s++) {
    for (const [x, y, , n] of packed[(s - 11) % Math.min(3, packed.length)].d)
      if (n) {
        n.x = x
        n.y = y
      }
    const c = await compact(nodes, 5000, s * 7919, shape)
    if (cancelled()) return null
    used += c.spent
    if (!best || c.score < best.score) best = c
  }
  nodes.forEach((n, i) => {
    n.x = best!.X[i]
    n.y = best!.Y[i]
  })
  ;(function f(n: TreeNode, d: number) {
    n.depth = d
    n.w = edgeW(n)
    n.kids.forEach((k) => f(k, d + 1))
  })(root, 0)
  return nodes.sort((a, b) => a.depth - b.depth)
}
