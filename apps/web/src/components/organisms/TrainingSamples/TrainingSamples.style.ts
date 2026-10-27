import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Facts = styled('dl')(({ theme }) => ({
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: theme.spacing(1.5),
  margin: theme.spacing(0, 0, 2),
  '& > div': { display: 'flex', flexDirection: 'column-reverse', gap: 2 },
  '& dt': { ...theme.typography.caption, color: theme.palette.text.secondary },
  '& dd': { ...theme.typography.h5, margin: 0 },
}))

export const Samples = styled('ul')(({ theme }) => ({
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1),
  '& > li': {
    padding: theme.spacing(1, 1.25),
    borderRadius: radius.md,
    backgroundColor: theme.palette.background.raised,
  },
  '& q': { ...theme.typography.body2, overflowWrap: 'anywhere' },
}))

export const Meta = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.spacing(0.75),
  marginTop: theme.spacing(0.75),
  color: theme.palette.text.secondary,
}))

export const LowTag = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  padding: '1px 8px',
  borderRadius: radius.tag,
  backgroundColor: theme.palette.warning.surface,
  color: theme.palette.warning.ink,
  whiteSpace: 'nowrap',
}))

export const Missing = styled('span')(({ theme }) => ({
  color: theme.palette.text.secondary,
}))
