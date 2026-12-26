import type { Leaf, Taxon } from './types'

export const LIFE = 48460
const API = 'https://api.inaturalist.org/v1'
const locale = () => encodeURIComponent(navigator.language || 'en')

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
export class ApiError extends Error {
  constructor(
    message: string,
    public status?: number
  ) {
    super(message)
  }
}
async function api(path: string, tries = 3) {
  for (let i = 0; ; i++) {
    let r: Response | undefined
    try {
      r = await fetch(API + path)
    } catch (e) {
      if (i >= tries)
        throw new ApiError(
          "Couldn't reach iNaturalist. Check your connection and try again."
        )
    }
    if (r && r.ok) return r.json()
    if (r && r.status !== 429 && r.status < 500)
      throw new ApiError('iNaturalist answered ' + r.status, r.status)
    if (i >= tries)
      throw new ApiError(
        'iNaturalist is busy right now. Try again in a minute.'
      )
    await sleep(1500 * 2 ** i)
  }
}
export async function fetchTaxa(
  ids: (number | string)[],
  onBatch: (taxa: Taxon[], done: number) => void
) {
  for (let i = 0; i < ids.length; i += 30) {
    const d = await api(
      `/taxa/${ids.slice(i, i + 30).join(',')}?locale=${locale()}`
    )
    onBatch(d.results, Math.min(ids.length, i + 30))
    if (i + 30 < ids.length) await sleep(600)
  }
}
export async function loadUser(user: string, say: (text: string) => void) {
  const leaves: Leaf[] = []
  for (let page = 1, total = 1; leaves.length < total; page++) {
    const d = await api(
      `/observations/species_counts?user_id=${encodeURIComponent(user)}&per_page=500&page=${page}&locale=${locale()}`
    )
    total = d.total_results
    if (!d.results.length) break
    leaves.push(
      ...d.results.map((r: { taxon: Taxon; count: number }) => ({
        ...r.taxon,
        obs: r.count,
      }))
    )
    say(
      `Collecting species: ${leaves.length.toLocaleString()} of ${total.toLocaleString()}`
    )
  }
  const info = new Map<number, Taxon>()
  if (leaves.length) {
    say("Working out how they're related")
    try {
      const d = await api(
        `/observations/taxonomy?user_id=${encodeURIComponent(user)}`
      )
      for (const t of d.results) info.set(t.id, t)
    } catch (e) {
      /* the per-taxon lookup below fills any gap */
    }
    const need = new Set<number>()
    for (const l of leaves)
      for (const a of l.ancestor_ids)
        if (a !== l.id && a !== LIFE && !info.has(a)) need.add(a)
    if (need.size)
      await fetchTaxa([...need], (res, n) => {
        res.forEach((t) => info.set(t.id, t))
        say(`Working out how they're related: ${n} of ${need.size} groups`)
      })
  }
  return { leaves, info }
}
