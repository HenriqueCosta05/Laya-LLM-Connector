import { memo } from 'react'
import type { Tone } from '@laya/contracts'

import { Bar, Hint, List, Meta } from './ShareList.style'

export interface ShareDatum {
  label: string
  value: number
  /** Bar colour; primary when omitted. */
  tone?: Tone
  /** Short explanation after the label, hidden on phones. */
  hint?: string
}

export interface ShareListProps {
  /** In display order, usually largest first. */
  data: ShareDatum[]
  /** Text beside each label, e.g. `(v) => `${v}%``. */
  formatValue: (value: number) => string
  /** Labels are identifiers (secret kinds, errors): render them monospaced. */
  mono?: boolean
}

/** Ranked list of labelled horizontal bars, each scaled to the largest value. */
const ShareList = memo(function ShareList({
  data,
  formatValue,
  mono = false,
}: ShareListProps) {
  const top = Math.max(...data.map((d) => d.value), 0)

  return (
    <List>
      {data.map((d) => (
        <li key={d.label}>
          <Meta mono={mono}>
            <span title={d.label}>
              {d.label}
              {d.hint && <Hint> · {d.hint}</Hint>}
            </span>
            <span>{formatValue(d.value)}</span>
          </Meta>
          {/* Scaled to the top item so the ranking reads at a glance. */}
          <Bar
            aria-hidden
            tone={d.tone ?? 'accent'}
            style={{ width: top ? `${(d.value / top) * 100}%` : 0 }}
          />
        </li>
      ))}
    </List>
  )
})

export default ShareList
