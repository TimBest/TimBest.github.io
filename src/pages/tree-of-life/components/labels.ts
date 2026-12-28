import type { TreeNode } from './types'

export const cap = (s: string) =>
  s
    .replace(
      /(^|\s)(\p{L})/gu,
      (_, a: string, b: string) => a + b.toUpperCase()
    )
    .replace(/ (And|Of|The|In|With) /g, (w) => w.toLowerCase())
export const label = (n: TreeNode) => (n.common ? cap(n.common) : n.name)
const trim = (n: TreeNode) => {
  const full = label(n),
    parts = full.replace(/,? (and allies|including .*)$/i, '').split(/,/)
  // "Hawk, Sphinx and Allied Moths" is about moths, so "Hawk" alone won't do.
  const last = full.split(' ').pop()!
  return parts.length > 1 &&
    !/s$/.test(parts[0]) &&
    !/(^allies|[^s])$/i.test(last)
    ? `${parts[0]} ${last}`
    : parts[0]
}
// "Sunflowers" the order and "Sunflowers" the family: the inner one shows its scientific name.
export const shortLabel = (n: TreeNode) => {
  const t = trim(n)
  for (let p = n.parent; p; p = p.parent)
    if (p.rank !== 'root' && !p.fork && trim(p) === t) return n.name
  return t
}
// Space around a name on its own patch of colour, in px.
export const PILL = { x: 7, y: 3 }
// Groups big enough, or high enough up, that a reader needs their name to get around.
export const isMain = (n: TreeNode, root: TreeNode) =>
  n.lvl === 70 || n.n >= root.n * (n.lvl >= 50 ? 0.025 : 0.05)
// Text size in px, by place in the tree: kingdom, then main groups, then the rest.
export const nameSize = (n: TreeNode, root: TreeNode, phone: boolean) => {
  const [kingdom, main, group] = phone ? [16, 13, 11.5] : [20, 15.5, 12.5]
  return n.lvl === 70 ? kingdom : isMain(n, root) ? main : group
}
export const photoUrl = (n: TreeNode, size: string) =>
  (n.photo?.square_url || n.photo?.url || '').replace(
    /\/square(\.\w+)/,
    `/${size}$1`
  )
