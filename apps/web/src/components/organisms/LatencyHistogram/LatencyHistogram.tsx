import { memo } from 'react'
import { useTheme } from '@mui/material/styles'
import { bucketLabel, formatMs } from '@laya/contracts'
import type { Latency } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import {
  ChartBox,
  ChartNote,
  Svg,
} from '#/components/organisms/Chart/Chart.style'
import { useElementWidth } from '#/hooks/useElementWidth'

export interface LatencyHistogramProps {
  latency: Latency
}

const HEIGHT = 170
const BOTTOM = 24
const PAD = 14

/** How the measured latencies spread over the buckets; buckets past the timeout in red. */
const LatencyHistogram = memo(function LatencyHistogram({
  latency,
}: LatencyHistogramProps) {
  const theme = useTheme()
  const [ref, width] = useElementWidth<HTMLDivElement>()

  if (!latency.n) {
    return (
      <EmptyState title="Sem medições.">
        A distribuição aparece depois da primeira classificação.
      </EmptyState>
    )
  }

  const { histogram, timeout_ms: timeout } = latency
  const top = Math.max(...histogram.map(([, n]) => n), 1)
  const innerH = HEIGHT - BOTTOM - PAD
  const slot = width / histogram.length
  const bars = histogram.map(([upper, n], i) => ({
    n,
    over: upper === null || upper > timeout,
    label: bucketLabel(upper, histogram[i - 1]?.[0] ?? 0),
    x: slot * i + 3,
    h: (innerH * n) / top,
  }))

  return (
    <ChartBox ref={ref}>
      {width > 0 && (
        <Svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label="Distribuição de latência"
        >
          {bars.map((b) => (
            <g key={b.label}>
              <rect
                x={b.x}
                y={PAD + innerH - b.h}
                width={Math.max(slot - 6, 1)}
                height={Math.max(b.h, b.n ? 1 : 0)}
                rx={2}
                fill={
                  b.over ? theme.palette.error.main : theme.palette.primary.main
                }
              >
                <title>
                  {b.label}: {b.n}
                </title>
              </rect>
              {b.n > 0 && (
                <text
                  x={b.x + (slot - 6) / 2}
                  y={PAD + innerH - b.h - 4}
                  textAnchor="middle"
                >
                  {b.n}
                </text>
              )}
              <text x={b.x + (slot - 6) / 2} y={HEIGHT - 6} textAnchor="middle">
                {b.label}
              </text>
            </g>
          ))}
        </Svg>
      )}
      <ChartNote>
        Barras vermelhas ficam acima do timeout de {formatMs(timeout)}: nessas o
        hook já desistiu e seguiu sem a dica.
      </ChartNote>
    </ChartBox>
  )
})

export default LatencyHistogram
