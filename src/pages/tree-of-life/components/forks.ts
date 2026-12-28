import type { TreeNode } from './types'

// The tree that published studies agree on, made by scripts/tree-of-life-ages.py.
// Every array is indexed by position in the tree; insides come before what holds them.
export interface Studied {
  at: Map<string, number> // where each species and group is
  parent: number[]
  age: (number | undefined)[]
  depth: number[]
}

export const nothingStudied: Studied = {
  at: new Map(),
  parent: [],
  age: [],
  depth: [],
}

// Reads nested brackets: (inside,inside)Name:age. A species leaves out its genus if it is the
// same as the last one: Buteo lineatus,_jamaicensis
export function readStudied(text: string): Studied {
  const at = new Map<string, number>(),
    parent: number[] = [],
    age: (number | undefined)[] = [],
    open: number[][] = [[]]
  let genus = ''
  for (const [, start, inside, end, alone] of text.matchAll(
    /(\()|(\))([^,()]*)|([^,()]+)/g
  )) {
    if (start) {
      open.push([])
      continue
    }
    const me = parent.length
    if (inside) for (const k of open.pop()!) parent[k] = me
    let [name, date] = (inside ? end : alone).split(':')
    if (name[0] === '_') name = `${genus} ${name.slice(1)}`
    else if (name.includes(' ')) genus = name.split(' ')[0]
    if (name) at.set(name, me)
    parent.push(-1)
    age.push(date ? Number(date) : undefined)
    open[open.length - 1].push(me)
  }
  const depth: number[] = new Array(parent.length).fill(0)
  for (let i = parent.length; i--; )
    if (parent[i] >= 0) depth[i] = depth[parent[i]] + 1
  return { at, parent, age, depth }
}

const meet = ({ parent, depth }: Studied, a: number, b: number) => {
  while (a !== b && a >= 0 && b >= 0)
    if (depth[a] >= depth[b]) a = parent[a]
    else b = parent[b]
  return a === b ? a : -1
}

// Closer relatives share a line for longer. Adds a plain fork, without a name or a circle,
// wherever studies say that some of a group's branches belong together. Where a fork is drawn
// is up to the layout: only circles stand at their date.
export function addForks(root: TreeNode, studied: Studied) {
  const { at, parent, depth } = studied
  const place = new Map<TreeNode, number>()
  const locate = (n: TreeNode): number => {
    const inside = n.kids.map(locate).filter((p) => p >= 0)
    let p = at.get(n.name) ?? -1
    if (p < 0 && inside.length)
      p = inside.reduce((a, b) => (a < 0 ? a : meet(studied, a, b)))
    if (p < 0 && n.leaf)
      // An undated species goes with its genus, or the closest group that has a place.
      for (const a of [...n.lin!].reverse())
        if (a.lvl < 60 && at.has(a.name)) {
          p = at.get(a.name)!
          break
        }
    place.set(n, p)
    return p
  }
  locate(root)

  const join = (n: TreeNode) => {
    n.kids.forEach(join)
    if (n.kids.length < 3) return
    const placed = n.kids
      .filter((k) => place.get(k)! >= 0)
      .sort((a, b) => place.get(a)! - place.get(b)!)
    // Positions run in tree order, so every fork is where two neighbours meet.
    const points = new Set<number>()
    for (let i = 1; i < placed.length; i++) {
      const p = meet(studied, place.get(placed[i - 1])!, place.get(placed[i])!)
      if (p >= 0) points.add(p)
    }
    const above = (p: number) => {
      for (p = parent[p]; p >= 0; p = parent[p]) if (points.has(p)) return p
      return -1
    }
    const inside = new Map<number, TreeNode[]>([[-1, []]])
    points.forEach((p) => inside.set(p, []))
    for (const k of placed) {
      const p = place.get(k)!
      inside.get(k.leaf && points.has(p) ? p : above(p))!.push(k)
    }
    for (const p of [...points].sort((a, b) => depth[b] - depth[a])) {
      const kids = inside.get(p)!
      if (kids.length)
        inside.get(above(p))!.push(kids.length === 1 ? kids[0] : makeFork(kids))
    }
    n.kids = [...n.kids.filter((k) => place.get(k)! < 0), ...inside.get(-1)!]
    n.kids.forEach((k) => (k.parent = n))
  }
  join(root)
}

function makeFork(kids: TreeNode[]) {
  const fork: TreeNode = {
    ...kids[0],
    id: '',
    name: '',
    common: undefined,
    rank: 'fork',
    lvl: 0,
    leaf: false,
    fork: true,
    anc: undefined,
    age: 0,
    color: kids.every((k) => k.color === kids[0].color)
      ? kids[0].color
      : kids[0].parent!.color,
    kids,
    n: kids.reduce((s, k) => s + k.n, 0),
  }
  return fork
}
