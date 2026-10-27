import { styled } from '@mui/material/styles'
import type { Tone } from '@laya/contracts'

import { toneColor } from '#/global/theme'

export const List = styled('ul')(({ theme }) => ({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.5),
}))

export const Meta = styled('div', {
  shouldForwardProp: (prop) => prop !== 'mono',
})<{ mono: boolean }>(({ theme, mono }) => ({
  ...theme.typography.body2,
  display: 'flex',
  justifyContent: 'space-between',
  gap: theme.spacing(2),
  marginBottom: theme.spacing(0.5),
  '& > span:first-of-type': {
    flex: '1 1 0',
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    ...(mono ? theme.typography.code : {}),
  },
  '& > span:last-of-type': {
    fontWeight: theme.typography.fontWeightMedium,
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
}))

export const Hint = styled('span')(({ theme }) => ({
  color: theme.palette.text.secondary,
  [theme.breakpoints.down('sm')]: { display: 'none' },
}))

// A plain horizontal bar: data, not a progress indicator.
export const Bar = styled('div', {
  shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: Tone }>(({ theme, tone }) => ({
  height: 6,
  borderRadius: '0 3px 3px 0',
  backgroundColor: toneColor(theme, tone).main,
}))
