import { memo } from 'react'
import type { Tone } from '@laya/contracts'

import ToneDot from '#/components/atoms/ToneDot/ToneDot'
import { List } from './Legend.style'

export interface LegendItem {
  label: string
  tone: Tone
}

export interface LegendProps {
  items: LegendItem[]
}

/** Swatch + label per series, under a chart. */
const Legend = memo(function Legend({ items }: LegendProps) {
  return (
    <List>
      {items.map((item) => (
        <li key={item.label}>
          <ToneDot tone={item.tone} square />
          {item.label}
        </li>
      ))}
    </List>
  )
})

export default Legend
