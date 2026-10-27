import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Badge = styled('div')(({ theme }) => ({
  ...theme.typography.subtitle2,
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
  padding: theme.spacing(0.5, 1.25),
  borderRadius: radius.tag,
  backgroundColor: theme.palette.background.raised,
  color: theme.palette.text.primary,
  whiteSpace: 'nowrap',
}))

// Phones keep only the dot; the badge's aria-label and title still say what it means.
export const Label = styled('span')(({ theme }) => ({
  [theme.breakpoints.down('sm')]: { display: 'none' },
}))
