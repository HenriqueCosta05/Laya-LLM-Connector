import { memo } from 'react'
import type { Kpi } from '@laya/contracts'

import SmallSample from '#/components/atoms/SmallSample/SmallSample'
import { Note, Tile, Title, Value } from './KpiTile.style'

export interface KpiTileProps {
  kpi: Kpi
}

/** One headline figure, tinted ok/warn/bad when the domain grades it. */
const KpiTile = memo(function KpiTile({ kpi }: KpiTileProps) {
  return (
    <Tile tone={kpi.tone}>
      <Title>{kpi.title}</Title>
      <Value>{kpi.value}</Value>
      <Note>
        <span>{kpi.note}</span>
        {kpi.smallSample && <SmallSample />}
      </Note>
    </Tile>
  )
})

export default KpiTile
