import { memo } from 'react'
import { useTheme } from '@mui/material/styles'
import {
  KNOWN_ACTIONS,
  actionTone,
  actionsByDay,
  shortDay,
} from '@laya/contracts'
import type { Point } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import Legend from '#/components/molecules/Legend/Legend'
import { ChartBox, Svg } from '#/components/organisms/Chart/Chart.style'
import { toneColor } from '#/global/theme'
import { useElementWidth } from '#/hooks/useElementWidth'

export interface DailyActionsChartProps {
  series: Point[]
}

const HEIGHT = 230
const LEFT = 28
const BOTTOM = 26
const PAD = 10

/** Calls per day, stacked by action, for the last 14 days with records. */
const DailyActionsChart = memo(function DailyActionsChart({
  series,
}: DailyActionsChartProps) {
  const theme = useTheme()
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const days = actionsByDay(series)

  if (!days.length) {
    return (
      <EmptyState title="Sem dias registrados.">
        O log mensal ainda está vazio.
      </EmptyState>
    )
  }

  const totals = days.map((d) =>
    KNOWN_ACTIONS.reduce((sum, a) => sum + (d.counts[a] ?? 0), 0),
  )
  const tick = Math.max(1, Math.ceil(Math.max(...totals) / 4))
  const top = tick * 4
  const innerH = HEIGHT - BOTTOM - PAD
  const slot = Math.max(width - LEFT - 4, 1) / days.length
  const bar = Math.min(28, slot * 0.6)
  // On narrow plots, label every other day so the dates never collide.
  const labelEvery = slot < 30 ? 2 : 1

  return (
    <ChartBox ref={ref}>
      {width > 0 && (
        <Svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Ações do hook por dia"
        >
          {[0, 1, 2, 3, 4].map((k) => {
            const yy = PAD + innerH * (1 - k / 4)
            return (
              <g key={k}>
                <line className="grid" x1={LEFT} x2={width} y1={yy} y2={yy} />
                <text x={LEFT - 6} y={yy + 4} textAnchor="end">
                  {tick * k}
                </text>
              </g>
            )
          })}
          {days.map((d, i) => {
            const cx = LEFT + 4 + slot * i + (slot - bar) / 2
            let base = PAD + innerH
            return (
              <g key={d.day}>
                {KNOWN_ACTIONS.map((a) => {
                  const n = d.counts[a] ?? 0
                  if (!n) return null
                  const seg = (innerH * n) / top
                  base -= seg
                  return (
                    <rect
                      key={a}
                      x={cx}
                      y={base}
                      width={bar}
                      height={seg}
                      fill={toneColor(theme, actionTone(a)).main}
                    >
                      <title>
                        {d.day} · {a}: {n}
                      </title>
                    </rect>
                  )
                })}
                {(days.length - 1 - i) % labelEvery === 0 && (
                  <text x={cx + bar / 2} y={HEIGHT - 8} textAnchor="middle">
                    {shortDay(d.day)}
                  </text>
                )}
              </g>
            )
          })}
        </Svg>
      )}
      <Legend
        items={KNOWN_ACTIONS.map((a) => ({ label: a, tone: actionTone(a) }))}
      />
    </ChartBox>
  )
})

export default DailyActionsChart
