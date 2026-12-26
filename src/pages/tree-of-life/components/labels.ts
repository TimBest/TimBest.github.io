import type { TreeNode } from './types'

export const cap = (s: string) =>
  s
    .replace(
      /(^|\s)(\p{L})/gu,
      (_, a: string, b: string) => a + b.toUpperCase()
    )
    .replace(/ (And|Of|The|In|With) /g, (w) => w.toLowerCase())
export const label = (n: TreeNode) => (n.common ? cap(n.common) : n.name)
const trim = (n: TreeNode) =>
  label(n)
    .replace(/,? (and allies|including .*)$/i, '')
    .split(/,/)[0]
// "Sunflowers" the order and "Sunflowers" the family: the inner one shows its scientific name.
export const shortLabel = (n: TreeNode) => {
  const t = trim(n)
  for (let p = n.parent; p; p = p.parent)
    if (!p.twig && p.rank !== 'root' && trim(p) === t) return n.name
  return t
}
export const photoUrl = (n: TreeNode, size: string) =>
  (n.photo?.square_url || n.photo?.url || '').replace(
    /\/square(\.\w+)/,
    `/${size}$1`
  )
