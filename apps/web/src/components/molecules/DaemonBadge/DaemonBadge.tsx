import { memo } from 'react'
import { daemonBadge } from '@laya/contracts'
import type { DaemonStatus } from '@laya/contracts'

import ToneDot from '#/components/atoms/ToneDot/ToneDot'
import { Badge, Label } from './DaemonBadge.style'

export interface DaemonBadgeProps {
  status: DaemonStatus | null
  /** The portal itself did not answer. */
  error: Error | null
}

/** Whether the Laya daemon answers, as the portal sees it. Live region: changes are announced. */
const DaemonBadge = memo(function DaemonBadge({
  status,
  error,
}: DaemonBadgeProps) {
  const { label, tone, detail } = daemonBadge(status, error)

  return (
    <Badge role="status" aria-label={label} title={detail ?? label}>
      <ToneDot tone={tone} />
      <Label>{label}</Label>
    </Badge>
  )
})

export default DaemonBadge
