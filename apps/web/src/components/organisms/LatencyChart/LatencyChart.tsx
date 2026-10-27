import { memo } from 'react'
import { useTheme } from '@mui/material/styles'
import {
  KNOWN_ACTIONS,
  actionTone,
  formatSeconds,
  formatWhen,
  niceMax,
  shortDay,
} from '@laya/contracts'
import type { Point } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import Legend from '#/components/molecules/Legend/Legend'
import { ChartBox, Svg } from '#/components/organisms/Chart/Chart.style'
import { toneColor } from '#/global/theme'
import { useElementWidth } from '#/hooks/useElementWidth'

export interface LatencyChartProps {
  series: Point[]
  timeoutMs: number
}

const HEIGHT = 230
const LEFT = 48
const BOTTOM = 26
const PAD = 10

type Measured = Point & { latency_ms: number }

/** Every measured call in chronological order, against the hook timeout. */
const LatencyChart = memo(function LatencyChart({
  series,
  timeoutMs,
}: LatencyChartProps) {
  const theme = useTheme()
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const points = series.filter((p): p is Measured => p.latency_ms !== null)

  if (!points.length) {
    return (
      <EmptyState title="Nenhuma latência registrada ainda.">
        Cada prompt classificado pelo hook entra aqui; comandos com{' '}
        <code>/</code> e prompts curtos são ignorados e não medem latência.
      </EmptyState>
    )
  }

  const top = niceMax(
    Math.max(...points.map((p) => p.latency_ms), timeoutMs) * 1.12,
  )
  const innerW = Math.max(width - LEFT - PAD, 1)
  const innerH = HEIGHT - BOTTOM - PAD
  const step = innerW / Math.max(points.length - 1, 1)
  const x = (i: number) => LEFT + (points.length > 1 ? i * step : innerW / 2)
  const y = (v: number) => PAD + innerH * (1 - v / top)
  const ticks = [0, 1, 2, 3, 4].map((k) => (top * k) / 4)
  const dayStarts = points.flatMap((p, i) =>
    i === 0 || p.ts.slice(0, 10) !== points[i - 1]?.ts.slice(0, 10)
      ? [{ i, day: p.ts.slice(0, 10) }]
      : [],
  )
  const present = KNOWN_ACTIONS.filter((a) =>
    points.some((p) => p.action === a),
  )

  return (
    <ChartBox ref={ref}>
      {width > 0 && (
        <Svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`Latência de ${points.length} chamadas em ordem cronológica, timeout de ${formatSeconds(timeoutMs)}`}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line
                className="grid"
                x1={LEFT}
                x2={width - PAD}
                y1={y(t)}
                y2={y(t)}
              />
              <text x={LEFT - 6} y={y(t) + 4} textAnchor="end">
                {formatSeconds(t)}
              </text>
            </g>
          ))}
          {dayStarts.map(({ i, day }) => (
            <g key={day}>
              <line
                className="grid"
                x1={x(i)}
                x2={x(i)}
                y1={PAD}
                y2={HEIGHT - BOTTOM}
                opacity={0.6}
              />
              <text x={x(i) + 4} y={HEIGHT - 8}>
                {shortDay(day)}
              </text>
            </g>
          ))}
          <line
            className="limit"
            x1={LEFT}
            x2={width - PAD}
            y1={y(timeoutMs)}
            y2={y(timeoutMs)}
          />
          <text
            className="limit"
            x={width - PAD}
            y={y(timeoutMs) - 6}
            textAnchor="end"
          >
            timeout {formatSeconds(timeoutMs)}
          </text>
          {points.length > 1 && (
            <polyline
              className="path"
              points={points
                .map((p, i) => `${x(i)},${y(p.latency_ms)}`)
                .join(' ')}
            />
          )}
          {points.map((p, i) => (
            <circle
              key={`${p.ts}-${i}`}
              cx={x(i)}
              cy={y(p.latency_ms)}
              r={4}
              fill={toneColor(theme, actionTone(p.action)).main}
            >
              <title>
                {formatWhen(p.ts)} · {p.action} · {formatSeconds(p.latency_ms)}
              </title>
            </circle>
          ))}
        </Svg>
      )}
      <Legend items={present.map((a) => ({ label: a, tone: actionTone(a) }))} />
    </ChartBox>
  )
})

export default LatencyChart
