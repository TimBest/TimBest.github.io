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
  common?: string
  anc?: number[]
  photo?: Photo | null
  obs?: number
  status?: Status
  lin?: { rank: string; name: string; lvl: number }[]
  // layout
  x: number
  y: number
  r: number
  w: number
  depth: number
  // text measured once, then reused
  shown?: boolean
  groupText?: { key: string; size: number; lines: string[] }
  leafText?: { key: string; lines: string[] }
}
