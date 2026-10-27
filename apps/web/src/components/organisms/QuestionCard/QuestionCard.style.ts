import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Card = styled('section', {
  shouldForwardProp: (prop) => prop !== 'invalid',
})<{ invalid: boolean }>(({ theme, invalid }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.5),
  padding: theme.spacing(2),
  borderRadius: radius.md,
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${invalid ? theme.palette.warning.main : theme.palette.divider}`,
}))

/** id | type | threshold | remove; wraps to two rows on phones. */
export const Head = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(1),
  alignItems: 'start',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  [theme.breakpoints.up('sm')]: {
    gridTemplateColumns: 'minmax(0, 1fr) 150px 110px auto',
  },
}))

export const TypeAndThreshold = styled('div')(({ theme }) => ({
  display: 'contents',
  [theme.breakpoints.down('sm')]: {
    gridColumn: '1 / -1',
    gridRow: 2,
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) 110px',
    gap: theme.spacing(1),
  },
}))

export const Issues = styled('ul')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  paddingLeft: theme.spacing(2),
  color: theme.palette.warning.ink,
}))
