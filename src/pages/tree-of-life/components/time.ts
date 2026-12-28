export interface Span {
  name: string
  from: number // million years ago
  to: number
  color: string
}

// International Chronostratigraphic Chart, dates and colours (lightly rounded).
export const ERAS: Span[] = [
  { name: 'Cenozoic', from: 66, to: 0, color: '#f2f91d' },
  { name: 'Mesozoic', from: 251.9, to: 66, color: '#67c5ca' },
  { name: 'Paleozoic', from: 538.8, to: 251.9, color: '#99c08d' },
  { name: 'Precambrian', from: 4567, to: 538.8, color: '#f74370' },
]
export const PERIODS: Span[] = [
  { name: 'Quaternary', from: 2.6, to: 0, color: '#f9f97f' },
  { name: 'Neogene', from: 23, to: 2.6, color: '#ffe619' },
  { name: 'Paleogene', from: 66, to: 23, color: '#fd9a52' },
  { name: 'Cretaceous', from: 145, to: 66, color: '#7fc64e' },
  { name: 'Jurassic', from: 201.4, to: 145, color: '#34b2c9' },
  { name: 'Triassic', from: 251.9, to: 201.4, color: '#a85bb0' },
  { name: 'Permian', from: 298.9, to: 251.9, color: '#f04028' },
  { name: 'Carboniferous', from: 358.9, to: 298.9, color: '#67a599' },
  { name: 'Devonian', from: 419.6, to: 358.9, color: '#cb8c37' },
  { name: 'Silurian', from: 443.8, to: 419.6, color: '#b3e1b6' },
  { name: 'Ordovician', from: 485.4, to: 443.8, color: '#009270' },
  { name: 'Cambrian', from: 538.8, to: 485.4, color: '#7fa056' },
  { name: 'Proterozoic', from: 2500, to: 538.8, color: '#f73563' },
  { name: 'Archean', from: 4031, to: 2500, color: '#f0047f' },
  { name: 'Hadean', from: 4567, to: 4031, color: '#ae027e' },
]

// Where the axis may bend. Between two knots time runs evenly.
const KNOTS = [
  0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 50, 60, 70, 80, 90,
  100, 120, 140, 160, 180, 200, 225, 250, 300, 350, 400, 450, 500, 550, 600,
  700, 800, 1000, 1200, 1500, 2000, 2500, 3000, 3500, 4000, 4567,
]
const TICKS = [
  0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 120, 150,
  200, 250, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1500, 2000, 2500,
  3000, 3500, 4000,
]

export interface TimeScale {
  y: (age: number) => number // 0 is today, older is further down
  max: number // the oldest age shown
  height: number
  ticks: number[]
}

// Photos get the room: every million years that has some gets a share, half of it on either side.
// The names of groups are small and make do with the rest.
export function timeScale(
  photos: number[],
  oldest: number,
  height: number,
  rest: number // share of the height that goes to time itself, photos or not
): TimeScale {
  const max = Math.min(4567, Math.max(2, oldest * 1.02))
  const knots = [...KNOTS.filter((k) => k < max), max]
  const even = Math.sqrt(max)
  const count = new Map<number, number>()
  for (const a of photos) count.set(a, (count.get(a) || 0) + 1)
  // More photos of the same age stand side by side, so they need only a little more height.
  const share = [...count].map(([a, n]) => [a, Math.sqrt(n)]),
    all = share.reduce((s, [, n]) => s + n, 0) || 1
  const room = knots.slice(1).map((to, i) => {
    const from = knots[i]
    let within = 0
    for (const [a, n] of share) {
      if (a > from && a < to) within += n
      else if (a === from || a === to) within += n / 2
    }
    // the rest follows the square root of time, so empty stretches keep some room too
    return (
      ((1 - rest) * within) / all +
      (rest * (Math.sqrt(to) - Math.sqrt(from))) / even
    )
  })
  // Neighbours share room, or the axis would jump from one stretch to the next.
  const smooth = room.map(
    (r, i) => 0.5 * r + 0.25 * (room[i - 1] ?? r) + 0.25 * (room[i + 1] ?? r)
  )
  smooth[0] /= 2 // nothing sits at today itself
  const total = smooth.reduce((s, r) => s + r, 0),
    ys = [0]
  for (const r of smooth) ys.push(ys[ys.length - 1] + (r / total) * height)
  return {
    y(age) {
      const a = Math.max(0, Math.min(max, age))
      let i = 1
      while (i < knots.length - 1 && knots[i] < a) i++
      const t = (a - knots[i - 1]) / (knots[i] - knots[i - 1])
      return ys[i - 1] + t * (ys[i] - ys[i - 1])
    },
    max,
    height,
    ticks: TICKS.filter((t) => t <= max),
  }
}

export const formatAge = (age: number) =>
  age >= 1000
    ? `${(age / 1000).toFixed(1).replace(/\.0$/, '')} billion`
    : `${Math.round(age)} million`
export const periodOf = (age: number) =>
  PERIODS.find((p) => age <= p.from)?.name || 'Hadean'
// Short, for the card beside the pointer.
export const formatSplit = (age: number, leaf: boolean) =>
  `${leaf ? 'Split off' : 'Shared ancestor'} ${
    age > 1 ? `${age.toLocaleString()} Ma ago` : 'in the last 1 Ma'
  }`
