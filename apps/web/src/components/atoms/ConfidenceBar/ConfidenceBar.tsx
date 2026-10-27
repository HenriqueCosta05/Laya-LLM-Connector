import { memo } from 'react'
import { formatConfidence } from '@laya/contracts'
import type { Tone } from '@laya/contracts'

import { Bar, Fill, Mark, Track } from './ConfidenceBar.style'

export interface ConfidenceBarProps {
  /** 0..1; null shows an empty track and "…". */
  value: number | null
  tone: Tone
  /** Draws a tick where answers start counting as confident. */
  threshold?: number
}

/** A confidence as a short bar plus the number; the number carries the data. */
const ConfidenceBar = memo(function ConfidenceBar({
  value,
  tone,
  threshold,
}: ConfidenceBarProps) {
  return (
    <Bar>
      <Track aria-hidden>
        <Fill tone={tone} style={{ width: `${100 * (value ?? 0)}%` }} />
        {threshold !== undefined && (
          <Mark
            style={{ left: `${100 * threshold}%` }}
            title={`limiar ${formatConfidence(threshold)}`}
          />
        )}
      </Track>
      <span>{formatConfidence(value)}</span>
    </Bar>
  )
})

export default ConfidenceBar
