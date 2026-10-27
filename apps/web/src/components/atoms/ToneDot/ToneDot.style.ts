import { styled } from '@mui/material/styles'
import type { Tone } from '@laya/contracts'

import { toneColor } from '#/global/theme'

export const Dot = styled('span', {
  shouldForwardProp: (prop) => prop !== 'tone' && prop !== 'square',
})<{ tone: Tone; square: boolean }>(({ theme, tone, square }) => ({
  display: 'inline-block',
  flexShrink: 0,
  width: 8,
  height: 8,
  borderRadius: square ? 2 : '50%',
  backgroundColor: toneColor(theme, tone).main,
}))
