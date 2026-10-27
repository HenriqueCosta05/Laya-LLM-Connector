import { styled } from '@mui/material/styles'
import type { Tone } from '@laya/contracts'

import { radius, toneColor } from '#/global/theme'

/** 2 columns on phones, 3 from sm, 6 from lg: one row of KPIs on a desktop. */
export const KpiGrid = styled('section')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(1.5),
  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  [theme.breakpoints.up('sm')]: {
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  },
  [theme.breakpoints.up('lg')]: {
    gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
  },
}))

export const Tile = styled('div', {
  shouldForwardProp: (prop) => prop !== 'tone',
})<{ tone: Tone | null }>(({ theme, tone }) => {
  const color = tone ? toneColor(theme, tone) : null
  return {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(0.5),
    padding: '12px 16px 14px',
    borderRadius: radius.md,
    backgroundColor: color ? color.surface : theme.palette.background.paper,
    border: `1px solid ${color ? 'transparent' : theme.palette.divider}`,
    color: color ? color.ink : theme.palette.text.primary,
  }
})

export const Title = styled('h2')(({ theme }) => ({
  ...theme.typography.subtitle2,
  margin: 0,
  color: theme.palette.text.secondary,
}))

export const Value = styled('div')(({ theme }) => ({
  ...theme.typography.h4,
  whiteSpace: 'nowrap',
}))

export const Note = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  marginTop: 'auto',
  color: theme.palette.text.secondary,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.spacing(0.5),
}))
