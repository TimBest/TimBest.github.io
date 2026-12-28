import { contrast, mix } from './colors'
import { SLOT } from './layout'
import { label, photoUrl } from './labels'
import {
  GROW,
  LEADING,
  leafR,
  type Name,
  pillHigh,
  placeNames,
} from './placement'
import {
  ACCENT,
  CARD,
  FONT,
  FONT_SMALL,
  INK,
  PAPER,
  PHONE,
  RULE,
  SOFT_INK,
  WASH,
} from './theme'
import { ERAS, formatSplit, PERIODS, type Span, type TimeScale } from './time'
import type { StatusKind, TreeNode } from './types'

export { FONT, FONT_SMALL }
export const BACKGROUND = PAPER

type Box = [number, number, number, number]
interface Camera {
  x: number
  y: number
  k: number
}
const DISC = 'M-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0z'
const DIAMOND = 'M0 -11L11 0L0 11L-11 0z'
// Shape as well as colour tells the flags apart: ticks for native, diamonds for not.
export const FLAGS: Record<
  StatusKind,
  { fill: string; line: string; shape: string; mark: string; outline?: boolean }
> = {
  native: {
    fill: ACCENT,
    line: CARD,
    shape: DISC,
    mark: 'M-4 .5L-1 3.5L4.5 -3',
  },
  wider: {
    fill: CARD,
    line: ACCENT,
    shape: DISC,
    mark: 'M-4 .5L-1 3.5L4.5 -3',
    outline: true,
  },
  introduced: {
    fill: CARD,
    line: '#a8480f',
    shape: DIAMOND,
    mark: 'M-4 0H4',
    outline: true,
  },
  naturalized: {
    fill: '#a8480f',
    line: CARD,
    shape: DIAMOND,
    mark: 'M-4 0H4',
  },
  invasive: {
    fill: '#9c1228',
    line: CARD,
    shape: DIAMOND,
    mark: 'M0 -5.5V1M0 4V5',
  },
}

const FADED = 0.28 // how much is left of what is not in focus
const FOCUS_MS = 180
const HOVER_MS = 90 // a pointer passing over things doesn't set them all off
const FLY_MS = 650
// The strip of periods and eras at the right edge, and room for the ages beside it.
export const timeRoom = () =>
  innerWidth <= PHONE ? { bar: 38, ages: 44 } : { bar: 48, ages: 54 }
const PAD = 16 // px kept free around the fitted tree

export type TreeView = ReturnType<typeof createTreeView>

// Draws the tree on a canvas and handles moving around in it.
export function createTreeView(
  cv: HTMLCanvasElement,
  onPick: (n: TreeNode | null) => void,
  insets: () => { top: number; bottom: number; right?: number } // space covered by the controls
) {
  const cx = cv.getContext('2d')!,
    stop = new AbortController(),
    on = { signal: stop.signal }
  let W = 0,
    H = 0,
    dpr = 1,
    V: Camera = { x: 0, y: 0, k: 1 },
    fitK = 0.1,
    nodes: TreeNode[] = [],
    root: TreeNode | null = null,
    time: TimeScale | null = null,
    bounds: Box = [0, 0, 1, 1]
  let hover: TreeNode | null = null,
    picked: TreeNode | null = null,
    pointed = 0, // when the pointer came to rest on the hovered node
    fly: { a: Camera; to: () => Camera; t: number } | null = null,
    rest = insets(), // as they are with no details open
    born = 0,
    grown = 0, // ms until every branch has grown
    last = 0,
    dirty = true,
    raf = 0
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const invalidate = () => {
    dirty = true
  }
  const flags = (Object.keys(FLAGS) as StatusKind[]).map(
    (kind) =>
      [
        kind,
        new Path2D(FLAGS[kind].shape),
        new Path2D(FLAGS[kind].mark),
      ] as const
  )
  function drawFlag(kind: StatusKind, x: number, y: number, s: number) {
    const [, shape, mark] = flags.find((f) => f[0] === kind)!
    cx.save()
    cx.translate(x, y)
    cx.scale(s, s)
    cx.lineWidth = 4
    cx.strokeStyle = PAPER
    cx.stroke(shape)
    cx.fillStyle = FLAGS[kind].fill
    cx.fill(shape)
    cx.strokeStyle = FLAGS[kind].line
    if (FLAGS[kind].outline) {
      cx.lineWidth = 1.5
      cx.stroke(shape)
    }
    cx.lineWidth = 2.4
    cx.stroke(mark)
    cx.restore()
  }
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1)
    W = innerWidth
    H = innerHeight
    cv.width = W * dpr
    cv.height = H * dpr
    invalidate()
  }
  // The part of the screen the tree can use.
  function free(i = insets()): Box {
    const { bar, ages } = timeRoom()
    return [
      PAD,
      i.top + 14,
      W - (i.right || 0) - bar - ages - PAD,
      H - i.bottom,
    ]
  }
  function fitTo(b: Box, area = free(), most = 3): Camera {
    const k = Math.min(
      most,
      Math.max(50, area[2] - area[0]) / (b[2] - b[0]),
      Math.max(50, area[3] - area[1]) / (b[3] - b[1])
    )
    return {
      k,
      x: (area[0] + area[2]) / 2 - (k * (b[0] + b[2])) / 2,
      y: (area[1] + area[3]) / 2 - (k * (b[1] + b[3])) / 2,
    }
  }
  function boxOf(n: TreeNode) {
    const b: Box = [1e9, 1e9, -1e9, -1e9]
    ;(function f(m: TreeNode) {
      const r = m.leaf ? SLOT : m.r
      b[0] = Math.min(b[0], m.x - r)
      b[1] = Math.min(b[1], m.y - r)
      b[2] = Math.max(b[2], m.x + r)
      b[3] = Math.max(b[3], m.y + r)
      m.kids.forEach(f)
    })(n)
    return b
  }
  // The target is asked for again on the way: opening the details covers part of the screen
  // only after the flight has begun.
  function go(to: () => Camera) {
    fly = { a: { ...V }, to, t: performance.now() }
    invalidate()
  }
  function goNode(n: TreeNode) {
    if (!n.leaf) {
      const b = boxOf(n)
      return go(() => fitTo(b, free(), 2))
    }
    const k = Math.max(V.k, 1.5)
    go(() => {
      const a = free()
      return {
        k,
        x: (a[0] + a[2]) / 2 - n.x * k,
        y: (a[1] + a[3]) / 2 - n.y * k,
      }
    })
  }

  // Photos: a few at a time, sharper version only when zoomed in.
  interface Pic {
    im: HTMLImageElement | null
    round?: HTMLCanvasElement // small ones are cut out once, which is much faster to draw
  }
  const pics = new Map<string, Pic>(),
    queue: [string, Pic][] = []
  let loading = 0
  function pic(url: string) {
    let p = pics.get(url)
    if (!p) {
      p = { im: null }
      pics.set(url, p)
      queue.push([url, p])
      pump()
    }
    return p
  }
  function round(p: Pic) {
    if (!p.round) {
      const im = p.im!,
        s = Math.min(im.naturalWidth, im.naturalHeight),
        c = (p.round = document.createElement('canvas')),
        x = c.getContext('2d')!
      c.width = c.height = 100
      x.arc(50, 50, 50, 0, 7)
      x.clip()
      x.drawImage(
        im,
        (im.naturalWidth - s) / 2,
        (im.naturalHeight - s) / 2,
        s,
        s,
        0,
        0,
        100,
        100
      )
    }
    return p.round
  }
  function pump() {
    while (loading < 12 && queue.length) {
      const [url, p] = queue.pop()!
      loading++
      const im = new Image()
      im.decoding = 'async'
      im.onload = () => {
        p.im = im
        loading--
        pump()
        invalidate()
      }
      im.onerror = () => {
        loading--
        pump()
      }
      im.src = url
    }
  }
  const circle = (x: number, y: number, r: number) => {
    cx.beginPath()
    cx.arc(x, y, Math.max(0, r), 0, 7)
  }
  const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3)

  // What the pointer is on, or else what is selected, stands out with all it belongs to
  // and all that belongs to it.
  let focus: TreeNode | null = null,
    kin: Set<TreeNode> | null = null,
    path = new Set<TreeNode>(),
    focused = 0
  function setFocus(n: TreeNode | null, now: number) {
    focus = n
    focused = now
    path = new Set()
    for (let m = n; m; m = m.parent) path.add(m)
    kin = n && new Set(path)
    if (n)
      (function f(m: TreeNode) {
        kin!.add(m)
        m.kids.forEach(f)
      })(n)
  }
  // Moves everything a step towards how clear it should be; true once there.
  function settle(ms: number) {
    const step = still.matches ? 1 : ms / FOCUS_MS
    let done = true
    for (const n of nodes) {
      const to = !kin || kin.has(n) ? 1 : 0,
        now = n.lit ?? 1
      n.lit = to > now ? Math.min(to, now + step) : Math.max(to, now - step)
      if (n.lit !== to) done = false
    }
    return done
  }
  const clarity = (n: TreeNode) => FADED + (1 - FADED) * (n.lit ?? 1)

  // Names in the group's own colour, dark enough to read.
  const inks = new Map<string, string>()
  function ink(color: string) {
    let c = inks.get(color)
    if (!c) {
      for (let share = 0.3; ; share += 0.1) {
        c = mix(color, INK, share)
        if (contrast(c, PAPER) >= 6 || share > 0.9) break
      }
      inks.set(color, c)
    }
    return c
  }
  // The chart's official colours, softened to sit on the paper.
  const prints = new Map<string, string>()
  function printed(color: string) {
    let c = prints.get(color)
    if (!c) prints.set(color, (c = mix(color, PAPER, 0.45)))
    return c
  }
  // Where a photo is missing or still on its way.
  const blanks = new Map<string, string>()
  function blank(color: string) {
    let c = blanks.get(color)
    if (!c) blanks.set(color, (c = mix(WASH, color, 0.15)))
    return c
  }
  let names: ReturnType<typeof placeNames> | null = null
  const showing = new Map<string, { name: Name; a: number }>()
  function fitted() {
    fitK = fitTo(bounds, free(rest)).k
    names = null
  }
  function placed() {
    if (!names) {
      const area = free(rest),
        v = fitTo(bounds, area)
      names = placeNames(
        cx,
        nodes,
        root!,
        fitK,
        [
          (6 - v.x) / v.k,
          (area[1] - v.y) / v.k,
          (area[2] + PAD - v.x) / v.k,
          (area[3] - v.y) / v.k,
        ],
        W <= PHONE
      )
    }
    return names(V.k)
  }
  // Names in and beside the discs; true while any of them is still fading.
  function drawNames(ms: number, g: (n: TreeNode) => number) {
    const { k } = V,
      step = still.matches ? 1 : ms / FOCUS_MS,
      grow = Math.max(1, Math.min(1.6, k / GROW)),
      wanted = new Set<string>()
    let fading = false
    for (const name of placed()) {
      wanted.add(name.key)
      if (!showing.has(name.key)) showing.set(name.key, { name, a: 0 })
    }
    cx.textAlign = 'center'
    cx.textBaseline = 'middle'
    cx.lineJoin = 'round'
    for (const [key, s] of showing) {
      const want = wanted.has(key) && g(s.name.n) === 1
      s.a = want ? Math.min(1, s.a + step) : Math.max(0, s.a - step)
      if (s.a < 1) fading = true
      if (!s.a) {
        if (!wanted.has(key)) showing.delete(key)
        continue
      }
      const { n, lines, font, inside, pill, rank } = s.name,
        scale = inside ? k : grow,
        size = Math.min(s.name.size * scale, inside ? 40 : 1e3),
        r = (n.leaf ? leafR(n, k) : n.r) * k,
        x = n.x * k + V.x + s.name.ux * r + s.name.ox * scale,
        y = n.y * k + V.y + s.name.uy * r + s.name.oy * scale,
        lead = size * LEADING,
        half = (lines.length * lead) / 2
      if (x < -150 || x > W + 150 || y < -half || y > H + half) continue
      cx.globalAlpha = s.a * (inside ? 1 : 0.1 + 0.9 * clarity(n))
      cx.font = font.replace('$', String(size))
      // under the name, how many finds, once that is large enough to read
      let small = inside && size * 0.52 >= 11 ? size * 0.52 : 0
      if (half + small > r * 0.8) small = 0
      const at = (i: number) =>
        y + (i - (lines.length - 1) / 2) * lead + size * 0.05 - small * 0.6
      if (pill) {
        const w = s.name.w * scale,
          h = pillHigh(s.name.h * scale, r)
        cx.globalAlpha = s.a
        cx.beginPath()
        cx.roundRect(x - w, y - h, w * 2, h * 2, h)
        if (path.has(n)) {
          cx.strokeStyle = INK
          cx.lineWidth = 5
          cx.stroke()
        }
        cx.fillStyle = mix(PAPER, n.color, clarity(n))
        cx.fill()
        if (r > h) {
          circle(x, y, r)
          cx.fill()
        }
      }
      if (inside || pill) cx.fillStyle = CARD
      else {
        cx.strokeStyle = PAPER
        cx.lineWidth = rank < 2 ? 5 : 4
        lines.forEach((l, i) => cx.strokeText(l, x, at(i)))
        cx.fillStyle = rank === 2 ? ink(n.color) : INK
      }
      lines.forEach((l, i) => cx.fillText(l, x, at(i)))
      if (small) {
        cx.font = `500 ${small}px ${FONT_SMALL}`
        cx.fillText(n.n.toLocaleString(), x, at(lines.length) - lead * 0.12)
      }
    }
    cx.globalAlpha = 1
    return fading
  }

  function wrap(text: string, width: number) {
    const out: string[] = []
    for (const w of text.split(/\s+/)) {
      const t = out.length ? `${out[out.length - 1]} ${w}` : ''
      if (t && cx.measureText(t).width <= width) out[out.length - 1] = t
      else out.push(w)
    }
    return out
  }
  const crop = (
    im: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number
  ) => {
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight),
      sw = w / s,
      sh = h / s
    cx.drawImage(
      im,
      (im.naturalWidth - sw) / 2,
      (im.naturalHeight - sh) / 2,
      sw,
      sh,
      x,
      y,
      w,
      h
    )
  }
  // The species seen most in a group stand for it on its card.
  const faces = (n: TreeNode) => {
    const all: TreeNode[] = []
    ;(function f(m: TreeNode) {
      if (m.leaf && photoUrl(m, 'small')) all.push(m)
      m.kids.forEach(f)
    })(n)
    return all.sort((a, b) => (b.obs || 0) - (a.obs || 0)).slice(0, 3)
  }
  let shownFaces: [TreeNode, TreeNode[], Box] | null = null
  // Beside the group with all it holds if there is room, or else beside the node itself, and
  // never under the controls.
  function cardSpot(n: TreeNode, w: number, h: number) {
    const [x0, y0, x1, y1] = free(),
      nx = n.x * V.k + V.x,
      ny = n.y * V.k + V.y,
      y = Math.max(y0, Math.min(y1 - h, ny - h / 2)),
      b = shownFaces![2],
      far = [b[2] * V.k + V.x + 12, b[0] * V.k + V.x - 12 - w]
        .filter((x) => x >= x0 && x + w <= x1)
        .sort((p, q) => Math.abs(p + w / 2 - nx) - Math.abs(q + w / 2 - nx))[0]
    if (far !== undefined && Math.abs(far + w / 2 - nx) < 420) return [far, y]
    const r = (n.leaf ? leafR(n, V.k) : n.r) * V.k + 14,
      right = nx + r + w <= x1 || x1 - nx > nx - x0
    return [Math.max(x0, Math.min(x1 - w, right ? nx + r : nx - r - w)), y]
  }
  function drawCard(n: TreeNode, a: number) {
    const w = 224,
      pad = 14,
      inner = w - pad * 2,
      titleFont = `600 21px ${FONT}`,
      latinFont = `italic 500 14px ${FONT_SMALL}`
    if (shownFaces?.[0] !== n) shownFaces = [n, faces(n), boxOf(n)]
    const photos = shownFaces[1],
      high = !photos.length ? 0 : n.leaf ? 158 : 84,
      count = n.leaf ? n.obs || 0 : n.n,
      what = n.leaf ? 'observation' : 'different find'
    cx.font = titleFont
    const title = wrap(label(n), inner)
    cx.font = latinFont
    const latin = label(n) === n.name ? [] : wrap(n.name, inner)
    const h = high + 13 + title.length * 22 + latin.length * 18 + 5 + 36 + 12
    const [x, y] = cardSpot(n, w, h)
    cx.save()
    cx.globalAlpha = a
    cx.translate(0, (1 - a) * 5)
    cx.beginPath()
    cx.roundRect(x, y, w, h, 8)
    cx.shadowColor = 'rgba(34, 48, 43, 0.28)'
    cx.shadowBlur = 22 * dpr
    cx.shadowOffsetY = 5 * dpr
    cx.fillStyle = CARD
    cx.fill()
    cx.shadowColor = 'transparent'
    cx.save()
    cx.clip()
    if (high) {
      cx.fillStyle = WASH
      cx.fillRect(x, y, w, high)
      const each = w / photos.length
      photos.forEach((p, i) => {
        const im =
          pic(photoUrl(p, n.leaf ? 'medium' : 'small')).im ||
          pic(photoUrl(p, 'square')).im
        if (im)
          crop(
            im,
            x + i * each,
            y,
            each - (i < photos.length - 1 ? 2 : 0),
            high
          )
      })
    }
    cx.fillStyle = n.color
    cx.fillRect(x, y + high, w, 4)
    cx.restore()
    cx.strokeStyle = RULE
    cx.lineWidth = 1
    cx.stroke()
    cx.textAlign = 'left'
    cx.textBaseline = 'alphabetic'
    let ty = y + high + 13
    const write = (
      lines: string[],
      font: string,
      color: string,
      lead: number
    ) => {
      cx.font = font
      cx.fillStyle = color
      for (const l of lines) cx.fillText(l, x + pad, (ty += lead) - lead * 0.12)
    }
    write(title, titleFont, INK, 22)
    write(latin, latinFont, SOFT_INK, 18)
    ty += 5
    write(
      [`${count.toLocaleString()} ${what}${count === 1 ? '' : 's'}`],
      `500 15px ${FONT_SMALL}`,
      INK,
      18
    )
    write(
      [formatSplit(n.age, !!n.leaf)],
      `500 15px ${FONT_SMALL}`,
      SOFT_INK,
      18
    )
    cx.restore()
  }

  // Lines across at round ages, straight behind the tree.
  function drawGrid() {
    cx.strokeStyle = RULE
    cx.lineWidth = 1
    cx.beginPath()
    for (const t of time!.ticks) {
      const y = Math.round(V.y + time!.y(t) * V.k) + 0.5
      if (y < 0 || y > H) continue
      cx.moveTo(0, y)
      cx.lineTo(W, y)
    }
    cx.stroke()
  }
  // Ages and the geological periods stay at the edge while the tree moves.
  function drawTime() {
    const { bar } = timeRoom(),
      ty = (age: number) => V.y + time!.y(age) * V.k,
      x = W - bar,
      { top } = insets()
    cx.fillStyle = PAPER
    cx.fillRect(x, 0, bar, H)
    cx.textAlign = 'center'
    cx.textBaseline = 'middle'
    cx.lineJoin = 'round'
    const column = (spans: Span[], left: number) => {
      for (const s of spans) {
        if (s.to >= time!.max) continue
        const a = Math.max(top, ty(s.to)),
          b = Math.min(H, ty(s.from))
        if (b - a < 1) continue
        cx.fillStyle = printed(s.color)
        cx.fillRect(left + 1, a, bar / 2 - 1, b - a - 1)
        cx.font = `600 14px ${FONT}`
        if (cx.measureText(s.name).width + 8 > b - a) continue
        cx.save()
        cx.translate(left + bar / 4, (a + b) / 2)
        cx.rotate(-Math.PI / 2)
        cx.fillStyle = INK
        cx.fillText(s.name, 0, 1)
        cx.restore()
      }
    }
    column(PERIODS, x)
    column(ERAS, x + bar / 2)
    cx.font = `500 13px ${FONT_SMALL}`
    cx.textAlign = 'right'
    cx.strokeStyle = PAPER
    cx.lineWidth = 4
    cx.fillStyle = SOFT_INK
    let last = -1e9
    for (const t of time!.ticks) {
      const y = ty(t)
      if (y < top + 6 || y > H - 8 || y - last < 18) continue
      last = y
      const text = t ? `${t.toLocaleString()} Ma` : 'Today'
      cx.strokeText(text, x - 6, y)
      cx.fillText(text, x - 6, y)
    }
  }

  function draw(now: number, ms: number) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cx.fillStyle = PAPER
    cx.fillRect(0, 0, W, H)
    if (!root || !time) return
    drawGrid()
    const { k } = V,
      S = dpr * k
    cx.setTransform(S, 0, 0, S, V.x * dpr, V.y * dpr)
    const L = -V.x / k - 80,
      T = -V.y / k - 80,
      R = (W - V.x) / k + 80,
      B = (H - V.y) / k + 80
    const age = still.matches ? 1e9 : now - born,
      g = (n: TreeNode) => ease((age - n.depth * 190) / 420)
    if (!settle(ms)) dirty = true
    cx.lineCap = 'round'
    const link = (n: TreeNode) => {
      const p = n.parent!,
        e = g(n),
        steps = n.path!
      if (
        !e ||
        Math.max(n.x, p.x) < L ||
        Math.min(n.x, p.x) > R ||
        Math.max(n.y, p.y) < T ||
        Math.min(n.y, p.y) > B
      )
        return
      const hot = path.has(n),
        // Zoomed out, bigger branches still stand out, and thin ones stay apart.
        thin = (0.9 + 0.3 * Math.log2(n.n)) / k
      cx.globalAlpha = clarity(n)
      cx.strokeStyle = hot ? INK : n.color
      cx.lineWidth = Math.max(n.w, hot ? 2.5 / k : Math.min(thin, n.w * 5))
      cx.beginPath()
      cx.moveTo(p.x, p.y)
      // grows bend by bend, and then up
      steps.forEach(([x0, y0, ax, ay, bx, by, x1, y1], i) => {
        const t = Math.min(1, e * steps.length - i)
        if (t <= 0) return
        cx.lineTo(x0, y0)
        if (t === 1) cx.bezierCurveTo(ax, ay, bx, by, x1, y1)
        else cx.lineTo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)
      })
      cx.stroke()
    }
    for (const n of nodes) if (n.parent && !path.has(n)) link(n)
    for (const n of path) if (n.parent) link(n)
    cx.globalAlpha = 1

    const hotW = Math.max(2.5, Math.min(5, 6 * k)) / k,
      // rings of one colour are drawn in one go, which matters with a thousand of them
      rings = new Map<string, TreeNode[]>(),
      seen: TreeNode[] = []
    for (const n of nodes) {
      if (n.fork) continue
      const photoR = leafR(n, k),
        px = photoR * 2 * k * dpr,
        size = px > 420 ? 'medium' : px > 100 ? 'small' : 'square',
        m = (n.leaf ? photoR : n.r) + 40
      if (n.x + m < L || n.x - m > R || n.y + m < T || n.y - m > B) continue
      const e = g(n)
      if (!e) continue
      const r = (n.leaf ? photoR : n.r) * e,
        hot = path.has(n)
      if (n.leaf) {
        let p = null
        if (n.photo && px > 5) {
          p = pic(photoUrl(n, size))
          if (!p.im && size !== 'square') p = pic(photoUrl(n, 'square'))
        }
        if (!p?.im) {
          circle(n.x, n.y, r)
          cx.fillStyle = blank(n.color)
          cx.fill()
        } else {
          if (size === 'square')
            cx.drawImage(round(p), n.x - r, n.y - r, r * 2, r * 2)
          else {
            cx.save()
            circle(n.x, n.y, r - 1)
            cx.clip()
            crop(p.im, n.x - r, n.y - r, r * 2, r * 2)
            cx.restore()
          }
        }
        // dashed: not identified to species yet
        const key = (hot ? INK : n.color) + (n.lvl > 10 ? '-' : '')
        const same = rings.get(key)
        if (same) same.push(n)
        else rings.set(key, [n])
      } else {
        circle(n.x, n.y, r)
        cx.fillStyle = n.color
        cx.fill()
        if (hot) {
          cx.strokeStyle = INK
          cx.lineWidth = hotW
          cx.stroke()
        }
      }
      seen.push(n)
    }
    for (const [key, ns] of rings) {
      const color = key.replace('-', '')
      cx.strokeStyle = color
      cx.lineWidth = color === INK ? hotW : Math.max(3.5, 1.4 / k)
      cx.setLineDash(color === key ? [] : [7, 6])
      cx.beginPath()
      for (const n of ns) {
        const r = leafR(n, k) * g(n)
        cx.moveTo(n.x + r, n.y)
        cx.arc(n.x, n.y, r, 0, 7)
      }
      cx.stroke()
    }
    cx.setLineDash([])
    for (const n of seen) {
      const c = clarity(n),
        r = n.leaf ? leafR(n, k) * g(n) : n.r
      if (n.status && g(n) === 1) {
        cx.globalAlpha = c
        drawFlag(n.status.kind, n.x + r * 0.74, n.y - r * 0.74, (1.35 * r) / 38)
      }
      // fading with paper on top keeps the links underneath from showing through
      if (c < 1) {
        cx.globalAlpha = 1 - c
        cx.fillStyle = PAPER
        circle(n.x, n.y, r + Math.max(2, 0.8 / k))
        cx.fill()
      }
      cx.globalAlpha = 1
    }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (drawNames(ms, g)) dirty = true
    drawTime()
    if (focus && focus === hover && focus !== picked && !fly) {
      const a = still.matches ? 1 : ease((now - focused) / FOCUS_MS)
      if (a < 1) dirty = true
      drawCard(focus, a)
    }
  }
  function frame(now: number) {
    if (fly) {
      const t = still.matches ? 1 : (now - fly.t) / FLY_MS,
        e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
        { a } = fly,
        b = fly.to()
      if (t >= 1) V = b
      else {
        // keep the centre moving evenly while the scale changes
        const kk = a.k * (b.k / a.k) ** e,
          ca = [(W / 2 - a.x) / a.k, (H / 2 - a.y) / a.k],
          cb = [(W / 2 - b.x) / b.k, (H / 2 - b.y) / b.k]
        V = {
          k: kk,
          x: W / 2 - kk * (ca[0] + (cb[0] - ca[0]) * e),
          y: H / 2 - kk * (ca[1] + (cb[1] - ca[1]) * e),
        }
      }
      if (now - fly.t > FLY_MS) fly = null
      dirty = true
    }
    const next = hover || picked
    if (next !== focus) {
      if (next === picked || now - pointed >= HOVER_MS) setFocus(next, now)
      dirty = true
    }
    if (root && now - born < grown) dirty = true
    if (dirty) {
      dirty = false
      // after a pause, start animating from here
      draw(now, now - last > 100 ? 16 : now - last)
      last = now
    }
    raf = requestAnimationFrame(frame)
  }

  // Input
  function at(px: number, py: number) {
    const x = (px - V.x) / V.k,
      y = (py - V.y) / V.k,
      slack = 4 / V.k
    for (let i = nodes.length; i--; ) {
      const n = nodes[i]
      if (n.fork) continue
      const r = n.leaf ? leafR(n, V.k) : n.r
      if (Math.hypot(n.x - x, n.y - y) < r + slack) return n
    }
    return null
  }
  function zoomAt(px: number, py: number, f: number) {
    fly = null
    const k = Math.max(fitK * 0.5, Math.min(6, V.k * f)),
      q = k / V.k
    V = { k, x: px - (px - V.x) * q, y: py - (py - V.y) * q }
    invalidate()
  }
  function point(n: TreeNode | null) {
    if (n === hover) return
    hover = n
    pointed = performance.now()
    cv.classList.toggle('hit', !!n)
    invalidate()
  }
  const ptr = new Map<number, [number, number]>()
  let moved = 0,
    pinch = 0
  const down = (e: PointerEvent) => {
    cv.setPointerCapture(e.pointerId)
    if (!ptr.size) moved = 0
    ptr.set(e.pointerId, [e.clientX, e.clientY])
    pinch = 0
    fly = null
  }
  const move = (e: PointerEvent) => {
    const p = ptr.get(e.pointerId)
    if (!p) {
      // a finger has nowhere to rest without touching
      if (e.pointerType === 'mouse') point(at(e.clientX, e.clientY))
      return
    }
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1]
    moved += Math.abs(dx) + Math.abs(dy)
    ptr.set(e.pointerId, [e.clientX, e.clientY])
    if (moved > 6) {
      cv.classList.add('drag')
      point(null)
    }
    V.x += dx / ptr.size
    V.y += dy / ptr.size
    if (ptr.size === 2) {
      const [a, b] = [...ptr.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1])
      if (pinch) zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch)
      pinch = d
    }
    invalidate()
  }
  const up = (e: PointerEvent) => {
    if (!ptr.delete(e.pointerId)) return
    pinch = 0
    if (!ptr.size) {
      cv.classList.remove('drag')
      if (moved <= 6 && e.type === 'pointerup') onPick(at(e.clientX, e.clientY))
    }
  }
  cv.addEventListener('pointerleave', () => point(null), on)
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      point(null)
      zoomAt(
        e.clientX,
        e.clientY,
        Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : e.ctrlKey ? 0.01 : 0.0016))
      )
    },
    { passive: false, ...on }
  )
  cv.addEventListener(
    'keydown',
    (e) => {
      const d = (
        {
          ArrowLeft: [70, 0],
          ArrowRight: [-70, 0],
          ArrowUp: [0, 70],
          ArrowDown: [0, -70],
        } as Record<string, number[]>
      )[e.key]
      if (d) {
        V.x += d[0]
        V.y += d[1]
        invalidate()
        e.preventDefault()
      } else if (e.key === '+' || e.key === '=') zoomAt(W / 2, H / 2, 1.3)
      else if (e.key === '-') zoomAt(W / 2, H / 2, 1 / 1.3)
      else if (e.key === '0') fitAll()
    },
    on
  )
  cv.addEventListener('pointerdown', down, on)
  cv.addEventListener('pointermove', move, on)
  cv.addEventListener('pointerup', up, on)
  cv.addEventListener('pointercancel', up, on)
  const fitAll = () => {
    if (root) go(() => fitTo(bounds))
  }
  const refit = () => {
    const atFit = !fly && Math.abs(V.k - fitK) < fitK * 0.02
    // Open details cover part of the screen, but the tree doesn't move aside for them.
    const now = insets()
    rest = picked ? { top: now.top, bottom: rest.bottom } : now
    resize()
    if (root) {
      fitted()
      if (atFit) V = fitTo(bounds, free(rest))
    }
  }
  addEventListener('resize', refit, on)

  resize()
  raf = requestAnimationFrame(frame)

  return {
    aspect() {
      const a = free()
      return Math.max(
        0.5,
        Math.min(2.2, (a[2] - a[0]) / Math.max(200, a[3] - a[1]))
      )
    },
    show(r: TreeNode, ns: TreeNode[], scale: TimeScale) {
      time = scale
      root = r
      nodes = ns
      bounds = boxOf(r)
      bounds[1] = Math.min(bounds[1], 0) // from today
      rest = insets()
      fitted()
      V = fitTo(bounds)
      fly = null
      hover = picked = null
      showing.clear()
      born = performance.now()
      grown = 700 + 190 * Math.max(...ns.map((n) => n.depth))
      invalidate()
    },
    clear() {
      root = null
      time = null
      nodes = []
      names = null
      showing.clear()
      fly = null
      hover = picked = null
      invalidate()
    },
    select(n: TreeNode | null) {
      picked = n
      hover = null
      invalidate()
    },
    goTo: goNode,
    fit: fitAll,
    refit,
    zoom: (f: number) => zoomAt(W / 2, H / 2, f),
    redraw() {
      // names or flags may have changed
      names = null
      invalidate()
    },
    destroy() {
      stop.abort()
      cancelAnimationFrame(raf)
    },
  }
}
