import { api, useful } from './inaturalist'
import type { Leaf, Place, Status } from './types'

const US = 1
const CANADA = 6712

// iNaturalist state and province names to NatureServe codes.
const REGIONS: Record<string, string> = Object.fromEntries(
  (
    'Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,' +
    'District of Columbia DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,' +
    'Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,' +
    'Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,' +
    'North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,' +
    'South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,' +
    'West Virginia WV,Wisconsin WI,Wyoming WY,Alberta AB,British Columbia BC,Manitoba MB,New Brunswick NB,' +
    'Newfoundland and Labrador NF,Northwest Territories NT,Nova Scotia NS,Nunavut NU,Ontario ON,' +
    'Prince Edward Island PE,Quebec QC,Saskatchewan SK,Yukon YT'
  )
    .split(',')
    .map((s) => [s.slice(0, -3), s.slice(-2)])
)
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/* ---------- NatureServe: native or exotic, per state and province ---------- */

interface Origin {
  native: boolean
  exotic: boolean
}
interface NatureServeRecord {
  scientificName: string
  speciesGlobal: { synonyms: string[] | null }
  nations: (Origin & {
    nationCode: string
    subnations: (Origin & { subnationCode: string })[]
  })[]
}
// Answers cover every state, so changing location doesn't ask again.
const known = new Map<string, NatureServeRecord[]>()

async function askNatureServe(names: string[]) {
  const todo = names.filter((n) => !known.has(n))
  const batches: string[][] = []
  for (let i = 0; i < todo.length; i += 20) batches.push(todo.slice(i, i + 20))
  const work = async () => {
    for (let batch = batches.shift(); batch; batch = batches.shift()) {
      const found: NatureServeRecord[] = []
      for (let page = 0, total = 1; page < total; page++) {
        const r = await fetch(
          'https://explorer.natureserve.org/api/data/speciesSearch',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              criteriaType: 'species',
              textCriteria: batch.map((searchToken) => ({
                paramType: 'textSearch',
                searchToken,
                matchAgainst: 'allScientificNames',
                operator: 'equals',
              })),
              pagingOptions: { page, recordsPerPage: 100 },
            }),
          }
        )
        if (!r.ok) throw new Error(`NatureServe answered ${r.status}`)
        const d = await r.json()
        found.push(...d.results)
        total = d.resultsSummary.totalPages
      }
      for (const name of batch) {
        const exact = found.filter((f) => f.scientificName === name)
        known.set(
          name,
          exact.length
            ? exact
            : found.filter((f) => f.speciesGlobal.synonyms?.includes(name))
        )
      }
    }
  }
  await Promise.all([work(), work(), work()])
}

// Native, exotic, or no clear answer when records disagree or say both.
function verdict(origins: (Origin | undefined)[]) {
  const said = origins.filter((o): o is Origin => !!o)
  if (!said.length || said.some((o) => o.native === o.exotic)) return null
  if (said.some((o) => o.native !== said[0].native)) return null
  return said[0].native ? 'native' : 'introduced'
}

/* ---------- US-RIIS: how established an introduced species is ---------- */

const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/\s[x×]\s?/g, ' ')
    .replace(/\s(ssp|subsp|var|f)\.\s/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

async function loadRiis(region: string | undefined) {
  const lists = await import('./us-riis.json')
  const [list, place] =
    region === 'AK'
      ? [lists.alaska, 'Alaska']
      : region === 'HI'
        ? [lists.hawaii, 'Hawaii']
        : [lists.contiguous, 'the contiguous United States']
  const kinds = new Map<string, 'invasive' | 'naturalized'>()
  list.naturalized.forEach((n) => kinds.set(n, 'naturalized'))
  list.invasive.forEach((n) => kinds.set(n, 'invasive'))
  return { kinds, place }
}

/* ---------- state lists: plants a state regulates as noxious or invasive ---------- */

async function loadStateList(region: string | undefined) {
  const { states } = await import('./state-plants.json')
  return new Set((states as Record<string, string[]>)[region || ''])
}

/* ---------- iNaturalist: everything else, everywhere else ---------- */

type Listing = {
  establishment_means: string
  place: { display_name: string }
} | null

// "Introduced" is passed down from country to county there, but "native" is not.
// So a species with nothing listed for the place is looked up in the areas around it.
async function askINaturalist(user: string, areas: Place[]) {
  const statuses = new Map<number, Status>()
  for (const area of areas) {
    const local = area === areas[0] || (area.admin_level || 0) >= 10
    for (let page = 1, seen = 0, total = 1; seen < total; page++) {
      const d = await api(
        `/observations/species_counts?user_id=${encodeURIComponent(user)}&place_id=${areas[0].id}&per_page=500&page=${page}&preferred_place_id=${area.id}`
      )
      total = d.total_results
      seen += d.results.length
      if (!d.results.length) break
      for (const { taxon } of d.results) {
        const listing: Listing = taxon.establishment_means
        if (!listing || statuses.has(taxon.id)) continue
        const means = listing.establishment_means
        const kind = /^(native|endemic)$/.test(means)
          ? local
            ? 'native'
            : 'wider'
          : /^(introduced|naturalised|invasive|managed)$/.test(means)
            ? 'introduced'
            : null
        if (kind)
          statuses.set(taxon.id, {
            kind,
            place: listing.place.display_name,
            source: 'iNaturalist',
            link: 'https://www.inaturalist.org',
          })
      }
    }
  }
  return statuses
}

/* ---------- together ---------- */

export async function loadStatuses(user: string, leaves: Leaf[], place: Place) {
  const outer = (place.ancestor_place_ids || []).filter((id) => id !== place.id)
  const around: Place[] = outer.length
    ? (await api(`/places/${outer.join(',')}`)).results
        .filter(useful)
        .sort((a: Place, b: Place) => b.admin_level! - a.admin_level!)
    : []
  const areas = [place, ...around]
  const country = areas.find((a) => a.id === US || a.id === CANADA)
  const nation = country && (country.id === US ? 'US' : 'CA')
  const state = country && areas.find((a) => a.admin_level === 10)
  const region = state && REGIONS[plain(state.name)]

  // NatureServe only knows species, not the broader groups some finds stop at.
  const species = leaves.filter((l) => l.rank_level <= 10)
  let missing = ''
  const [statuses, riis, stateList] = await Promise.all([
    askINaturalist(user, areas),
    nation === 'US' ? loadRiis(region) : null,
    nation === 'US' ? loadStateList(region) : null,
    nation &&
      askNatureServe(species.map((l) => l.name)).catch(() => {
        missing = "NatureServe didn't answer, so some flags may be missing"
      }),
  ])
  if (!nation) return { statuses, missing }

  for (const leaf of species) {
    const records = known.get(leaf.name) || []
    const listed = statuses.get(leaf.id)
    const names = [leaf.name]
    records.forEach((r) => names.push(r.scientificName))
    const spread =
      riis && names.map((n) => riis.kinds.get(nameKey(n))).find((k) => k)

    const nations = records.map((r) =>
      r.nations.find((n) => n.nationCode === nation)
    )
    const inNation = verdict(nations)
    const here = region
      ? verdict(
          nations.map((n) =>
            n?.subnations.find((s) => s.subnationCode === region)
          )
        )
      : inNation

    const disputed = here === 'native' && listed?.kind === 'introduced'
    let status = listed
    if (here) {
      // Two sources against one: keep iNaturalist's answer when US-RIIS backs it.
      status =
        disputed && spread
          ? { ...listed!, note: 'NatureServe lists it as native' }
          : {
              kind: here,
              place: (region ? state! : country!).display_name,
              source: 'NatureServe Explorer',
              link: 'https://explorer.natureserve.org',
              note: disputed ? 'iNaturalist lists it as introduced' : undefined,
            }
    } else if (inNation && !listed)
      status = {
        kind: inNation === 'native' ? 'wider' : inNation,
        place: country!.display_name,
        source: 'NatureServe Explorer',
        link: 'https://explorer.natureserve.org',
      }

    if (spread && (!status || status.kind === 'introduced'))
      status = {
        kind: spread,
        place: riis!.place,
        source: 'US-RIIS',
        link: 'https://doi.org/10.5066/P9KFFTOD',
        note: status?.note,
      }

    const synonyms = records.flatMap((r) => r.speciesGlobal.synonyms || [])
    if ([...names, ...synonyms].some((n) => stateList?.has(nameKey(n)))) {
      // States also list troublesome natives, like poison ivy. Those stay native.
      status =
        status?.kind === 'native' && !disputed
          ? { ...status, note: 'The state lists it as a noxious plant' }
          : {
              kind: 'invasive',
              place: state!.display_name,
              source: 'state plant list',
              link:
                region === 'AK' || region === 'HI'
                  ? 'https://doi.org/10.7294/JV9X-7656'
                  : 'https://doi.org/10.7275/HVE4-TS64',
              note: disputed ? 'NatureServe lists it as native' : undefined,
            }
    }
    if (status) statuses.set(leaf.id, status)
  }
  return { statuses, missing }
}
