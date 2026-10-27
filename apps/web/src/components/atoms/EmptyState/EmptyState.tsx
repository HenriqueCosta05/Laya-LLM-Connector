import { memo } from 'react'
import type { ReactNode } from 'react'

import { Box } from './EmptyState.style'

export interface EmptyStateProps {
  title: string
  /** What will show up here, and how to get it there. */
  children: ReactNode
}

const EmptyState = memo(function EmptyState({
  title,
  children,
}: EmptyStateProps) {
  return (
    <Box>
      <strong>{title}</strong>
      {children}
    </Box>
  )
})

export default EmptyState
