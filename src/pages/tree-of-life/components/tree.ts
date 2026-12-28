import { colorOf, ROOT_COLOR } from './colors'
import { LIFE } from './inaturalist'
import type { Leaf, Taxon, TreeNode } from './types'

export const MAJOR: Record<number, string> = {
  70: 'kingdom',
  60: 'phylum',
  50: 'class',
  40: 'order',
  30: 'family',
  20: 'genus',
}
const MIN_GROUP = 3 // a pair of species joins the next group up instead of getting its own circle
const CROWDED = 7 // more branches than this and a group is split further

// Keep a group only where the species actually split.
const node = (n: Partial<TreeNode>) =>
  ({
    kids: [],
    parent: null,
    color: '',
    n: 0,
    age: 0,
    x: 0,
    y: 0,
    r: 0,
    w: 0,
    depth: 0,
    ...n,
  }) as TreeNode

// With a focus, that group becomes the root and only what sits below it is kept.
export function buildTree(
  leaves: Leaf[],
  info: Map<number, Taxon>,
  focus?: Taxon
) {
  const root = node(
      focus
        ? {
            id: focus.id,
            name: focus.name,
            common: focus.preferred_common_name,
            rank: focus.rank,
            lvl: focus.rank_level,
            top: true,
          }
        : { id: LIFE, name: 'Life', rank: 'root', lvl: 100, top: true }
    ),
    groups = new Map<number, TreeNode>()
  for (const l of leaves) {
    const from = focus ? l.ancestor_ids.indexOf(focus.id) : 0
    if (from < 0 || l.id === focus?.id) continue
    if (focus) root.anc = l.ancestor_ids.slice(0, from + 1)
    let at = root
    const lin: NonNullable<TreeNode['lin']> = []
    for (const a of l.ancestor_ids) {
      if (a === LIFE || a === l.id) continue
      const t = info.get(a)
      if (!t) continue
      lin.push({ rank: t.rank, name: t.name, lvl: t.rank_level })
      if (!MAJOR[t.rank_level] || t.rank_level <= l.rank_level) continue
      if (focus && l.ancestor_ids.indexOf(a) <= from) continue
      let k = groups.get(a)
      if (!k) {
        k = node({
          id: a,
          name: t.name,
          common: t.preferred_common_name,
          rank: t.rank,
          lvl: t.rank_level,
          anc: l.ancestor_ids.slice(0, l.ancestor_ids.indexOf(a) + 1),
        })
        groups.set(a, k)
        at.kids.push(k)
      }
      at = k
    }
    // A coarse ID that is itself a kingdom still hangs from the root.
    at.kids.push(
      node({
        leaf: true,
        id: l.id,
        name: l.name,
        common: l.preferred_common_name,
        rank: l.rank,
        lvl: l.rank_level,
        photo: l.default_photo,
        obs: l.obs,
        lin,
        anc: l.ancestor_ids,
        n: 1,
      })
    )
  }
  const squash = (n: TreeNode): TreeNode => {
    if (n.leaf) return n
    n.kids = n.kids.map(squash)
    if (n.kids.length === 1 && !n.top && n.lvl !== 70) return n.kids[0]
    n.kids = n.kids.flatMap((k) =>
      !k.leaf && k.lvl !== 70 && k.n < MIN_GROUP ? k.kids : [k]
    )
    n.n = n.kids.reduce((s, k) => s + k.n, 0)
    return n
  }
  squash(root)
  // A crowded group is split by the ranks in between, like suborder or tribe.
  // Every fork is a real group with a name; finds that share none stay where they are.
  const split = (n: TreeNode, limit: number) => {
    while (n.rank !== 'root' && n.kids.length > limit) {
      const within = new Map<number, TreeNode[]>()
      for (const k of n.kids)
        for (const a of k.anc!.slice(k.anc!.indexOf(Number(n.id)) + 1))
          if (a !== k.id && info.has(a))
            within.set(a, [...(within.get(a) || []), k])
      let best: [Taxon, TreeNode[]] | null = null
      for (const [a, kids] of within) {
        if (kids.length < 2 || kids.length === n.kids.length) continue
        const t = info.get(a)!
        // The most finds; for the same finds, a main rank, then the closest group.
        const better =
          !best ||
          kids.length > best[1].length ||
          (kids.length === best[1].length &&
            (MAJOR[t.rank_level] || !MAJOR[best[0].rank_level]))
        if (better) best = [t, kids]
      }
      if (!best) break
      const [t, kids] = best,
        anc = kids[0].anc!
      n.kids = [
        ...n.kids.filter((k) => !kids.includes(k)),
        node({
          id: t.id,
          name: t.name,
          common: t.preferred_common_name,
          rank: t.rank,
          lvl: t.rank_level,
          anc: anc.slice(0, anc.indexOf(t.id) + 1),
          fork: limit < CROWDED,
          kids,
          n: kids.reduce((s, k) => s + k.n, 0),
        }),
      ]
    }
    n.kids.forEach((k) => split(k, limit))
  }
  split(root, CROWDED)
  // Everything else that shares a group below this one shares a line up to there, without a circle.
  split(root, 2)
  const paint = (n: TreeNode, p: TreeNode | null) => {
    n.parent = p
    n.color =
      colorOf(
        n.anc || [],
        (id) => (id === n.id ? n.lvl : info.get(id)?.rank_level) === 40
      ) || (p ? p.color : ROOT_COLOR)
    if (!n.leaf) n.kids.forEach((k) => paint(k, n))
  }
  paint(root, null)
  return root
}
