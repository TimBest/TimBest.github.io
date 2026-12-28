import * as React from 'react'
import styled, { css, keyframes } from 'styled-components'

import { INK, RULE } from './theme'

interface Twig {
  x1: number
  y1: number
  x2: number
  y2: number
  depth: number
  at: number // progress needed before it grows
  color: string
  leaf: boolean
}

const COLORS = ['#3f8f45', '#a98a3c', '#c9773a', '#3d86ad', '#8d5aa0']
const DEPTH = 4
const FORKS = [5, 3, 3, 2] // branches at the end of each length
const LENGTHS = [58, 82, 54, 34, 22]
const SPREADS = [2.7, 1.25, 1.3, 1]

// The same little tree every time, uneven enough to look grown.
const twigs: Twig[] = []
const sprout = (
  x: number,
  y: number,
  angle: number,
  depth: number,
  limb: number
) => {
  const i = twigs.length
  const length = LENGTHS[depth] * (depth ? 1 + 0.2 * Math.sin(i * 2.4) : 1)
  const x2 = x + Math.cos(angle) * length
  const y2 = y + Math.sin(angle) * length
  const leaf = depth === DEPTH || (depth === 3 && i % 4 === 0)
  twigs.push({
    x1: x,
    y1: y,
    x2,
    y2,
    depth,
    at: depth ? (depth - 1) * 0.21 + limb * 0.05 : 0,
    color: COLORS[limb] || INK,
    leaf,
  })
  if (leaf) return
  const forks = FORKS[depth]
  for (let f = 0; f < forks; f++)
    sprout(
      x2,
      y2,
      angle + (f / (forks - 1) - 0.5) * SPREADS[depth] + Math.sin(i + f) * 0.08,
      depth + 1,
      depth ? limb : f
    )
}
sprout(200, 292, -Math.PI / 2, 0, -1)

// How far along the messages say we are, from 0 to 1.
export const progressOf = (message: string) => {
  const digits = (s: string) => Number(s.replace(/\D/g, ''))
  const count = message.match(/(\d[\d.,\s]*) of (\d[\d.,\s]*)/)
  const part = count ? digits(count[1]) / (digits(count[2]) || 1) : 0
  if (message.startsWith('Collecting')) return 0.15 + 0.35 * part
  if (message.startsWith('Working out')) return 0.5 + 0.35 * part
  if (message.startsWith('Growing')) return 1
  return 0.12
}

const breathe = keyframes`
  50% { opacity: 0.7; }
`
const Drawing = styled.svg<{ $still: boolean }>`
  display: block;
  width: min(380px, 78vw);
  max-height: 46vh;
  overflow: visible;

  line {
    stroke-linecap: round;
  }
  line[pathLength] {
    stroke-dasharray: 1 2;
    transition: stroke-dashoffset 0.9s ease-out;
  }
  g {
    transition: transform 0.5s ease-out;
  }
  ${({ $still }) =>
    !$still &&
    css`
      circle {
        animation: ${breathe} 3.2s ease-in-out infinite;
      }
    `}
  @media (prefers-reduced-motion: reduce) {
    line,
    g {
      transition: none;
    }
    circle {
      animation: none;
    }
  }
`

// A pale tree that is inked in as the real one loads.
const Growing = ({
  progress,
  still = false,
}: {
  progress: number
  still?: boolean
}) => (
  <Drawing viewBox="0 0 400 300" aria-hidden="true" $still={still}>
    {twigs.map((t, i) => (
      <line
        key={i}
        x1={t.x1}
        y1={t.y1}
        x2={t.x2}
        y2={t.y2}
        stroke={RULE}
        strokeWidth="1"
      />
    ))}
    {twigs.map((t, i) => (
      <line
        key={i}
        x1={t.x1}
        y1={t.y1}
        x2={t.x2}
        y2={t.y2}
        pathLength="1"
        stroke={INK}
        strokeWidth={[4, 2.6, 1.7, 1.2, 1][t.depth]}
        style={{
          strokeDashoffset: progress > t.at ? 0 : 1.2,
          transitionDelay: `${t.depth * 260 + (i % 5) * 60}ms`,
        }}
      />
    ))}
    {twigs.map((t, i) => (
      <g
        key={i}
        style={{
          transform: `translate(${t.x2}px, ${t.y2}px) scale(${progress > t.at ? 1 : 0})`,
          transitionDelay: `${t.depth * 260 + 700 + (i % 5) * 60}ms`,
        }}
      >
        <circle
          r={t.leaf ? 5 : [7, 5, 3, 2.4][t.depth]}
          fill={t.color}
          style={{ animationDelay: `${(i % 7) * -0.45}s` }}
        />
      </g>
    ))}
  </Drawing>
)

export default Growing
