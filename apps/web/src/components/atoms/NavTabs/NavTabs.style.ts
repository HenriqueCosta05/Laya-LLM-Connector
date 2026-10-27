import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const List = styled('ul')(({ theme }) => ({
  display: 'flex',
  gap: theme.spacing(0.5),
  margin: 0,
  padding: 0,
  listStyle: 'none',
}))

// DESIGN.md tab-link: ink-2 at rest, ink on hover, accent underline when current.
export const TabLink = styled('a')(({ theme }) => ({
  ...theme.typography.subtitle2,
  display: 'block',
  padding: '10px 12px',
  borderRadius: radius.sm,
  color: theme.palette.text.secondary,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
  boxShadow: 'inset 0 -2px 0 transparent',
  '&:hover': { color: theme.palette.text.primary },
  '&[aria-current="page"]': {
    color: theme.palette.text.primary,
    boxShadow: `inset 0 -2px 0 ${theme.palette.primary.main}`,
  },
  '&:focus-visible': {
    outline: `2px solid ${theme.palette.focusRing}`,
    outlineOffset: -2,
  },
  [theme.breakpoints.down('sm')]: { padding: '10px 8px' },
}))
