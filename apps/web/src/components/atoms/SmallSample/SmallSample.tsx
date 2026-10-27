import { memo } from 'react'
import { SMALL_SAMPLE } from '@laya/contracts'

import { Pill } from './SmallSample.style'

/** Flags a statistic computed from too few observations to trust. */
const SmallSample = memo(function SmallSample() {
  return (
    <Pill title={`menos de ${SMALL_SAMPLE} observações`}>amostra pequena</Pill>
  )
})

export default SmallSample
