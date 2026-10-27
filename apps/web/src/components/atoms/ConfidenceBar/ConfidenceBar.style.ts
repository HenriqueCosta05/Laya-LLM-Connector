import { styled } from '@mui/material/styles'
import type { Tone } from '@laya/contracts'

import { radius, toneColor } from '#/global/theme'

export const Bar = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  minWidth: 120,
  fontVariantNumeric: 'tabular-nums',
}))

export const Track = styled('span')(({ theme }) => ({
  position: 'relative',
  flex: 1,
  height: 6,
  borderRadius: radius.sm,
  backgroundColor: theme.palette.background.raised,
}))

export const Fill = styled('span', {
  shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: Tone }>(({ theme, tone }) => ({
  display: 'block',
  height: '100%',
  borderRadius: radius.sm,
  backgroundColor: toneColor(theme, tone).main,
}))

/** Threshold tick across the track. */
export const Mark = styled('span')(({ theme }) => ({
  position: 'absolute',
  top: -3,
  bottom: -3,
  width: 2,
  marginLeft: -1,
  backgroundColor: theme.palette.text.primary,
  opacity: 0.6,
}))
