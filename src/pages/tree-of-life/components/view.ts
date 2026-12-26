import { LEAF_R, SLOT } from './layout'
import { label, photoUrl, shortLabel } from './labels'
import type { StatusKind, TreeNode } from './types'

export const FONT = '"Barlow Condensed", sans-serif'
export const FONT_SMALL = '"Barlow Semi Condensed", sans-serif'
export const BACKGROUND = '#1f2d2e'
const LIGHT = '#f3f1e7'
const DARK = '#132021'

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
    fill: LIGHT,
    line: '#1c7a3c',
    shape: DISC,
    mark: 'M-4 .5L-1 3.5L4.5 -3',
  },
  wider: {
    fill: DARK,
    line: LIGHT,
    shape: DISC,
    mark: 'M-4 .5L-1 3.5L4.5 -3',
    outline: true,
  },
  introduced: {
    fill: DARK,
    line: '#ffab6b',
    shape: DIAMOND,
    mark: 'M-4 0H4',
    outline: true,
  },
  naturalized: {
    fill: '#ffab6b',
    line: DARK,
    shape: DIAMOND,
    mark: 'M-4 0H4',
  },
  invasive: {
    fill: '#f0442e',
    line: '#fff',
    shape: DIAMOND,
    mark: 'M0 -5.5V1M0 4V5',
  },
}

const LEAF_TEXT = 0.8 // zoom at which names fit under the photos

export type TreeView = ReturnType<typeof createTreeView>

// Draws the tree on a canvas and handles moving around in it.
export function createTreeView(
  cv: HTMLCanvasElement,
  onPick: (n: TreeNode | null) => void,
  insets: () => { top: number; bottom: number } // space covered by the controls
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
    byCount: TreeNode[] = [],
    root: TreeNode | null = null,
    bounds: Box = [0, 0, 1, 1]
  let hover: TreeNode | null = null,
    picked: TreeNode | null = null,
    fly: { a: Camera; b: Camera; t: number } | null = null,
    born = 0,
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
    cx.strokeStyle = BACKGROUND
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
  function fitTo(b: Box, pad = 40): Camera {
    const { top, bottom: bot } = insets()
    const k = Math.min(
      3,
      (W - pad * 2) / (b[2] - b[0]),
      (H - top - bot) / (b[3] - b[1])
    )
    return {
      k,
      x: W / 2 - (k * (b[0] + b[2])) / 2,
      y: top + (H - top - bot) / 2 - (k * (b[1] + b[3])) / 2,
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
  function go(to: Camera) {
    if (still.matches) {
      V = to
      fly = null
    } else fly = { a: { ...V }, b: to, t: performance.now() }
    invalidate()
  }
  function goNode(n: TreeNode) {
    if (!n.leaf) return go(fitTo(boxOf(n)))
    const k = Math.max(V.k, 1.5)
    go({ k, x: W / 2 - n.x * k, y: H / 2 - n.y * k })
  }

  // Photos: a few at a time, sharper version only when zoomed in.
  interface Pic {
    im: HTMLImageElement | null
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
    return p.im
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
  function wrap(text: string, width: number, max: number) {
    const out = ['']
    const words = text.split(/\s+/)
    for (const w of words) {
      const t = out[out.length - 1] ? out[out.length - 1] + ' ' + w : w
      if (cx.measureText(t).width <= width || !out[out.length - 1])
        out[out.length - 1] = t
      else out.push(w)
    }
    if (out.length > max) {
      out.length = max
      out[max - 1] += '…'
    }
    for (let i = 0; i < out.length; i++)
      while (cx.measureText(out[i]).width > width && out[i].length > 3)
        out[i] = out[i].replace(/.…?$/, '…')
    return out
  }
  function groupText(n: TreeNode) {
    // fit the name inside the circle once, then reuse
    const key = shortLabel(n)
    if (n.groupText?.key === key) return n.groupText
    const w = n.r * 1.62
    let size = Math.min(34, n.r * 0.42),
      lines: string[]
    for (; ; size *= 0.92) {
      cx.font = `600 ${size}px ${FONT}`
      const longest = Math.max(
        ...shortLabel(n)
          .split(/\s+/)
          .map((s) => cx.measureText(s).width)
      )
      lines = wrap(shortLabel(n), w, 3)
      if (
        (longest <= w &&
          !lines.some((l) => l.endsWith('…')) &&
          lines.length * size < n.r * 1.25) ||
        size < 8
      )
        break
    }
    return (n.groupText = { key, size, lines })
  }
  const ease = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) ** 3)
  function onPath() {
    const s = new Set<TreeNode>()
    for (let m = hover || picked; m; m = m.parent) s.add(m)
    return s
  }

  function draw(now: number) {
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    cx.fillStyle = BACKGROUND
    cx.fillRect(0, 0, W, H)
    if (!root) return
    const { k } = V,
      S = dpr * k
    cx.setTransform(S, 0, 0, S, V.x * dpr, V.y * dpr)
    const L = -V.x / k - 80,
      T = -V.y / k - 80,
      R = (W - V.x) / k + 80,
      B = (H - V.y) / k + 80
    const age = still.matches ? 1e9 : now - born,
      path = onPath(),
      g = (n: TreeNode) => ease((age - n.depth * 190) / 420)
    cx.lineCap = 'round'
    for (const n of nodes) {
      const p = n.parent
      if (!p) continue
      const e = g(n)
      if (!e) continue
      if (
        Math.max(n.x, p.x) < L ||
        Math.min(n.x, p.x) > R ||
        Math.max(n.y, p.y) < T ||
        Math.min(n.y, p.y) > B
      )
        continue
      const hot = path.has(n)
      cx.strokeStyle = hot ? '#fff' : n.color
      cx.lineWidth = Math.max(n.w, (hot ? 2 : 0.6) / k)
      cx.beginPath()
      cx.moveTo(p.x, p.y)
      cx.lineTo(p.x + (n.x - p.x) * e, p.y + (n.y - p.y) * e)
      cx.stroke()
    }
    cx.textAlign = 'center'
    cx.textBaseline = 'middle'
    cx.lineJoin = 'round'
    const grow = 1 + 0.5 * Math.max(0, Math.min(1, (0.5 - k) / 0.15)),
      px = LEAF_R * 2 * grow * k * dpr,
      size = px > 420 ? 'medium' : px > 100 ? 'small' : 'square'
    for (const n of nodes) {
      const m = n.r + 40
      if (n.x + m < L || n.x - m > R || n.y + m < T || n.y - m > B) continue
      const e = g(n)
      if (!e) continue
      const r = n.r * e * (n.leaf ? grow : 1),
        hot = path.has(n)
      if (n.leaf) {
        let im = null
        if (n.photo && px > 5)
          im =
            pic(photoUrl(n, size)) ||
            (size !== 'square' ? pic(photoUrl(n, 'square')) : null)
        cx.fillStyle = im ? n.color : '#2b3d3e'
        cx.beginPath()
        cx.arc(n.x, n.y, r, 0, 7)
        cx.fill()
        if (im) {
          const s = Math.min(im.naturalWidth, im.naturalHeight)
          cx.save()
          cx.beginPath()
          cx.arc(n.x, n.y, Math.max(0, r - 2), 0, 7)
          cx.clip()
          cx.drawImage(
            im,
            (im.naturalWidth - s) / 2,
            (im.naturalHeight - s) / 2,
            s,
            s,
            n.x - r,
            n.y - r,
            r * 2,
            r * 2
          )
          cx.restore()
        }
        cx.strokeStyle = hot ? '#fff' : n.color
        cx.lineWidth = hot ? 5 * grow : 3.5
        if (n.lvl > 10) cx.setLineDash([7, 6])
        cx.beginPath()
        cx.arc(n.x, n.y, r, 0, 7)
        cx.stroke()
        cx.setLineDash([])
        if (n.status && e === 1)
          drawFlag(n.status.kind, n.x + r * 0.74, n.y - r * 0.74, 1.35 * grow)
        if (k >= LEAF_TEXT && e === 1) {
          cx.font = `500 12.5px ${FONT_SMALL}`
          if (n.leafText?.key !== label(n))
            n.leafText = { key: label(n), lines: wrap(label(n), 104, 2) }
          const ls = n.leafText!.lines
          cx.strokeStyle = BACKGROUND
          cx.lineWidth = 4
          cx.fillStyle = LIGHT
          ls.forEach((t, i) => {
            const y = n.y + LEAF_R + 11 + i * 13
            cx.strokeText(t, n.x, y)
            cx.fillText(t, n.x, y)
          })
        }
      } else {
        cx.fillStyle = n.color
        cx.beginPath()
        cx.arc(n.x, n.y, r, 0, 7)
        cx.fill()
        if (hot) {
          cx.strokeStyle = '#fff'
          cx.lineWidth = 4
          cx.stroke()
        }
        if (e < 1) continue
        const t = groupText(n)
        n.shown = t.size * k >= 7.5
        if (n.shown) {
          cx.fillStyle = DARK
          cx.font = `600 ${t.size}px ${FONT}`
          const h = t.size * 1.02,
            c = Math.max(8, t.size * 0.55),
            y0 = n.y - (t.lines.length * h + c - h) / 2
          t.lines.forEach((s, i) => cx.fillText(s, n.x, y0 + i * h))
          if (c * k > 5) {
            cx.font = `500 ${c}px ${FONT_SMALL}`
            cx.fillText(
              n.n.toLocaleString(),
              n.x,
              y0 + t.lines.length * h - h * 0.1
            )
          }
        }
      }
    }
    // Zoomed out, names are drawn map-style at a readable size wherever there is room:
    // groups first, largest to smallest, then species.
    cx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const used: Box[] = []
    const place = (lines: string[], s: number, x: number, ys: number[]) => {
      const w = Math.max(...lines.map((l) => cx.measureText(l).width)) / 2 + 3,
        h = (lines.length * s) / 2 + 1
      for (const y of ys) {
        const b: Box = [x - w, y - h, x + w, y + h]
        if (
          used.some(
            (u) => u[0] < b[2] && u[2] > b[0] && u[1] < b[3] && u[3] > b[1]
          )
        )
          continue
        used.push(b)
        lines.forEach((l, i) => {
          const ly = y + (i - (lines.length - 1) / 2) * s
          cx.strokeText(l, x, ly)
          cx.fillText(l, x, ly)
        })
        return
      }
    }
    if (age > 1200) {
      cx.strokeStyle = BACKGROUND
      cx.fillStyle = '#fff'
      cx.lineWidth = 5
      for (const n of byCount) {
        const x = n.x * k + V.x,
          y = n.y * k + V.y,
          r = n.r * k
        if (x < 0 || y < 0 || x > W || y > H) continue
        if (n.shown) {
          used.push([x - r * 0.8, y - r * 0.6, x + r * 0.8, y + r * 0.6])
          continue
        }
        const s =
          n.lvl === 70 || n === root ? 18 : n.n > root.n * 0.06 ? 15 : 13
        cx.font = `600 ${s}px ${FONT}`
        place([shortLabel(n)], s, x, [y, y + r + s * 0.6, y - r - s * 0.6])
      }
      if (k > 0.3 && k < LEAF_TEXT) {
        const s = 11
        cx.font = `500 ${s}px ${FONT}`
        cx.lineWidth = 3.5
        cx.fillStyle = LIGHT
        for (const n of nodes) {
          if (!n.leaf) continue
          const x = n.x * k + V.x,
            y = n.y * k + V.y
          if (x < 0 || y < 0 || x > W || y > H) continue
          const lines = wrap(label(n), Math.max(48, SLOT * 2 * k), 2)
          const r = LEAF_R * grow * k
          place(lines, s, x, [
            y + r + s * 0.4,
            y + r + s * 1.2,
            y - r - s * 0.4,
          ])
        }
      }
    }
    if (hover && (hover.leaf ? k < LEAF_TEXT : !hover.shown)) {
      const x = hover.x * k + V.x,
        y = hover.y * k + V.y - (hover.leaf ? LEAF_R * 1.5 : hover.r) * k - 18
      cx.font = `600 17px ${FONT}`
      const w = cx.measureText(label(hover)).width + 18
      const X = Math.max(4, Math.min(W - w - 4, x - w / 2))
      cx.fillStyle = LIGHT
      cx.beginPath()
      cx.roundRect(X, y - 13, w, 26, 5)
      cx.fill()
      cx.fillStyle = DARK
      cx.fillText(label(hover), X + w / 2, y + 1)
    }
  }
  function frame(now: number) {
    if (fly) {
      const t = (now - fly.t) / 650,
        e = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2
      if (t >= 1) {
        V = fly.b
        fly = null
      } else {
        // keep the centre moving evenly while the scale changes
        const { a, b } = fly,
          kk = a.k * (b.k / a.k) ** e,
          ca = [(W / 2 - a.x) / a.k, (H / 2 - a.y) / a.k],
          cb = [(W / 2 - b.x) / b.k, (H / 2 - b.y) / b.k]
        V = {
          k: kk,
          x: W / 2 - kk * (ca[0] + (cb[0] - ca[0]) * e),
          y: H / 2 - kk * (ca[1] + (cb[1] - ca[1]) * e),
        }
      }
      dirty = true
    }
    if (root && now - born < 5500) dirty = true
    if (dirty) {
      dirty = false
      draw(now)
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
      if (Math.hypot(n.x - x, n.y - y) < n.r + slack) return n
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
      const h = at(e.clientX, e.clientY)
      if (h !== hover) {
        hover = h
        cv.classList.toggle('hit', !!h)
        invalidate()
      }
      return
    }
    const dx = e.clientX - p[0],
      dy = e.clientY - p[1]
    moved += Math.abs(dx) + Math.abs(dy)
    ptr.set(e.pointerId, [e.clientX, e.clientY])
    if (moved > 6) cv.classList.add('drag')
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
      if (e.pointerType !== 'mouse') hover = null
    }
  }
  cv.addEventListener(
    'pointerleave',
    () => {
      hover = null
      invalidate()
    },
    on
  )
  cv.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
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
    if (root) {
      const v = fitTo(bounds)
      fitK = v.k
      go(v)
    }
  }
  const refit = () => {
    const atFit = Math.abs(V.k - fitK) < fitK * 0.02
    resize()
    if (root) {
      const v = fitTo(bounds)
      fitK = v.k
      if (atFit) {
        fly = null
        V = v
      }
    }
  }
  addEventListener('resize', refit, on)

  resize()
  raf = requestAnimationFrame(frame)

  return {
    aspect: () => Math.max(0.6, Math.min(1.7, W / Math.max(300, H - 150))),
    show(r: TreeNode, ns: TreeNode[]) {
      root = r
      nodes = ns
      byCount = ns.filter((n) => !n.leaf).sort((a, b) => b.n - a.n)
      bounds = boxOf(r)
      V = fitTo(bounds)
      fitK = V.k
      fly = null
      hover = picked = null
      born = performance.now()
      invalidate()
    },
    clear() {
      root = null
      nodes = []
      byCount = []
      hover = picked = null
      invalidate()
    },
    select(n: TreeNode | null) {
      picked = n
      invalidate()
    },
    goTo: goNode,
    fit: fitAll,
    refit,
    zoom: (f: number) => zoomAt(W / 2, H / 2, f),
    redraw: invalidate,
    destroy() {
      stop.abort()
      cancelAnimationFrame(raf)
    },
  }
}
