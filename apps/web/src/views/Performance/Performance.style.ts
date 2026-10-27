import { styled } from '@mui/material/styles'

/** 12-column grid from lg; one column below. `span` is the width in columns from lg. */
export const Grid = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(1.5),
  gridTemplateColumns: 'minmax(0, 1fr)',
  [theme.breakpoints.up('md')]: {
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
  },
  [theme.breakpoints.up('lg')]: {
    gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
  },
}))

export const Cell = styled('div', {
  shouldForwardProp: (prop) => prop !== 'span' && prop !== 'wide',
})<{ span: number; wide?: boolean }>(({ theme, span, wide = false }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.5),
  minWidth: 0,
  scrollMarginTop: 80,
  '& > *': { flex: '1 1 auto' },
  [theme.breakpoints.up('md')]: { gridColumn: wide ? '1 / -1' : 'auto' },
  [theme.breakpoints.up('lg')]: { gridColumn: `span ${span}` },
}))

export const Context = styled('p')(({ theme }) => ({
  ...theme.typography.body2,
  margin: 0,
  color: theme.palette.text.secondary,
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(0.5, 2),
  '& b': { color: theme.palette.text.primary, fontWeight: 500 },
}))
