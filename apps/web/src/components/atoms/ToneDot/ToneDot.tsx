import { memo } from 'react'
import type { Tone } from '@laya/contracts'

import { Dot } from './ToneDot.style'

export interface ToneDotProps {
  tone: Tone
  /** Square swatch for chart legends; round dot for statuses. */
  square?: boolean
}

/** Decorative colour mark. Always pair it with text: colour alone carries no meaning. */
const ToneDot = memo(function ToneDot({ tone, square = false }: ToneDotProps) {
  return <Dot aria-hidden tone={tone} square={square} />
})

export default ToneDot
