export interface Photo {
  url?: string
  square_url?: string
  attribution?: string
}

// The parts of an iNaturalist taxon this page uses.
export interface Taxon {
  id: number
  name: string
  rank: string
  rank_level: number
  preferred_common_name?: string
  ancestor_ids: number[]
  default_photo?: Photo | null
}

export type Leaf = Taxon & { obs: number }

export interface Place {
  id: number
  name: string
  display_name: string
  admin_level: number | null
  ancestor_place_ids: number[] | null
}

export type FoundPlace = Place & { count: number } // observations made there

// native: to the chosen place, or the state it is in.
// wider: only to the country around it.
// naturalized and invasive are introduced species that US-RIIS says more about.
export type StatusKind =
  | 'native'
  | 'wider'
  | 'introduced'
  | 'naturalized'
  | 'invasive'
export interface Status {
  kind: StatusKind
  place: string // where the source says so
  source: string
  link: string // the credit each source asks for
  note?: string
}

export interface TreeNode {
  id: number | string
  name: string
  rank: string
  lvl: number
  n: number // finds at or below this node
  color: string
  kids: TreeNode[]
  parent: TreeNode | null
  top?: boolean // the node the whole drawing grows from
  leaf?: boolean
  fork?: boolean // only where lines part: no circle, name or details
  common?: string
  anc?: number[]
  photo?: Photo | null
  obs?: number
  status?: Status
  lin?: { rank: string; name: string; lvl: number }[]
  // million years ago: when a group's members last shared an ancestor,
  // or when a find split from its closest living relative
  age: number
  // study: published. table: approximate, from ages.ts. estimate: from the group in basis.
  // fitted: moved back to be older than what is in it.
  dated?: 'study' | 'table' | 'estimate' | 'fitted'
  basis?: string
  // layout
  x: number
  y: number
  r: number
  w: number
  depth: number
  room?: number // how large a circle can get before it touches the next one
  path?: number[][] // from the parent, as bezier curves
  lit?: number // 1 in full colour, 0 faded back while something else is in focus
}
