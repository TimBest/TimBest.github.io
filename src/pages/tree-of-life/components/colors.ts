// Colours are worked out in OKLCH, where the same lightness looks equally light in any hue,
// so every branch reads as printed in the same strength of ink. Any that is too light for
// pale text on it (4.5:1) is darkened; lines are then at 4:1 or better on the paper.
import { CARD } from './theme'

type Shade = [number, number, number] // lightness, strength, hue

const linear = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
const gamma = (v: number) =>
  v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
const hex = (c: number[]) =>
  '#' +
  c
    .map((v) =>
      Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')

// Worked out once for each colour in use.
const known = new Map<Shade, string>()
function oklch([L, C, H]: Shade): string {
  const a = C * Math.cos((H * Math.PI) / 180),
    b = C * Math.sin((H * Math.PI) / 180),
    l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3,
    c = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
  // too strong for a screen in this hue: weaken it rather than shift it
  if (C > 0.01 && c.some((v) => v < -0.001 || v > 1.001))
    return oklch([L, C - 0.005, H])
  const color = hex(c.map((v) => gamma(Math.max(0, v))))
  return contrast(color, CARD) < 4.5 ? oklch([L - 0.005, C, H]) : color
}

export const mix = (from: string, to: string, share: number) => {
  const a = rgb(from),
    b = rgb(to)
  return hex(a.map((v, i) => v + (b[i] - v) * share))
}
const light = (c: string) => {
  const [r, g, b] = rgb(c).map(linear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

// Each family of colours: what the group itself gets, the shades its orders share out, and
// the orders that matter most, in the order they take a shade. Any other order picks one by
// its id. Only ids decide, so a species looks the same however the tree is filtered.
interface Family {
  own: Shade
  shades?: Shade[]
  orders?: number[]
}
const GREENS: Shade[] = [
  [0.55, 0.13, 134],
  [0.42, 0.095, 158],
  [0.52, 0.105, 168],
  [0.47, 0.115, 126],
  [0.37, 0.08, 146],
  [0.56, 0.12, 152],
  [0.45, 0.08, 178],
  [0.54, 0.115, 120],
  [0.41, 0.09, 132],
  [0.5, 0.125, 144],
]
const FAMILIES: Record<number, Family> = {
  // animals
  1: { own: [0.5, 0.105, 240] },
  47178: { own: [0.51, 0.095, 218] }, // ray-finned fish
  3: {
    own: [0.52, 0.17, 28],
    shades: [
      [0.55, 0.175, 34],
      [0.43, 0.14, 22],
      [0.54, 0.165, 14],
      [0.47, 0.13, 40],
      [0.46, 0.15, 8],
      [0.4, 0.105, 32],
      [0.55, 0.13, 22],
    ],
    // perching birds, hawks, ducks, woodpeckers, herons, shorebirds, landfowl
    orders: [7251, 71261, 6888, 17550, 67566, 67561, 573],
  },
  26036: { own: [0.43, 0.075, 58] }, // reptiles
  20978: { own: [0.55, 0.13, 55] }, // amphibians
  40151: {
    own: [0.54, 0.11, 82],
    shades: [
      [0.48, 0.1, 78],
      [0.55, 0.11, 90],
      [0.42, 0.08, 84],
    ],
    orders: [41573, 43698],
  },
  47120: { own: [0.45, 0.13, 300] }, // arthropods
  47158: {
    own: [0.48, 0.16, 308],
    shades: [
      [0.52, 0.17, 322],
      [0.43, 0.15, 294],
      [0.54, 0.15, 338],
      [0.55, 0.15, 304],
      [0.5, 0.14, 284],
      [0.39, 0.125, 316],
      [0.45, 0.13, 332],
    ],
    // butterflies, beetles, true bugs, wasps, dragonflies, crickets, flies
    orders: [47157, 47208, 47744, 47201, 47792, 47651, 47822],
  },
  47119: { own: [0.44, 0.13, 354] }, // arachnids
  47115: { own: [0.5, 0.125, 268] }, // molluscs
  // plants
  47126: { own: [0.46, 0.125, 144] },
  47124: {
    own: [0.48, 0.13, 142],
    shades: GREENS,
    // sunflowers, mints, roses, pinks, legumes, heathers, beeches, gentians, nances,
    // buttercups, soapberries, mustards, nightshades, mallows
    orders: [
      47605, 48151, 47132, 47366, 47123, 47181, 47853, 47363, 51820, 48232,
      47729, 71275, 48515, 48796,
    ],
  },
  47163: {
    own: [0.53, 0.115, 114],
    shades: [
      [0.56, 0.115, 110],
      [0.46, 0.1, 118],
      [0.52, 0.12, 124],
      [0.41, 0.085, 112],
    ],
    orders: [47218, 47162, 48073, 47329],
  },
  121943: { own: [0.5, 0.09, 176] }, // ferns
  136329: { own: [0.4, 0.075, 172] }, // conifers
  // the rest
  47170: {
    own: [0.5, 0.055, 72],
    shades: [
      [0.55, 0.06, 70],
      [0.44, 0.05, 66],
      [0.5, 0.045, 86],
    ],
    orders: [47167, 47380, 48327],
  },
  48222: { own: [0.5, 0.085, 198] },
  47686: { own: [0.52, 0.1, 48] },
  67333: { own: [0.5, 0.025, 230] },
  151817: { own: [0.5, 0.05, 280] },
  131236: { own: [0.52, 0.14, 2] },
}
export const ROOT_COLOR = oklch([0.42, 0.02, 160])

// The nearest family decides, then the order; ancestors run from the top down.
export function colorOf(anc: number[], isOrder: (id: number) => boolean) {
  let family: Family | undefined
  let shade: Shade | undefined
  for (const id of anc) {
    if (FAMILIES[id]) {
      family = FAMILIES[id]
      shade = family.own
    } else if (family?.shades && isOrder(id)) {
      const at = family.orders?.indexOf(id) ?? -1
      shade = family.shades[(at < 0 ? id : at) % family.shades.length]
    }
  }
  if (shade && !known.has(shade)) known.set(shade, oklch(shade))
  return shade && known.get(shade)
}
