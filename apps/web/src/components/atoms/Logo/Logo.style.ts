import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const LogoLink = styled('a')(({ theme }) => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.spacing(1.25),
  color: 'inherit',
  textDecoration: 'none',
  borderRadius: radius.sm,
  '&:focus-visible': {
    outline: `2px solid ${theme.palette.focusRing}`,
    outlineOffset: 2,
  },
}))

export const LogoMark = styled('span')(({ theme }) => ({
  display: 'grid',
  placeItems: 'center',
  width: 32,
  height: 32,
  borderRadius: radius.md,
  backgroundColor: theme.palette.primary.main,
  color: theme.palette.primary.contrastText,
  fontWeight: theme.typography.fontWeightBold,
  fontSize: 16,
}))

export const LogoText = styled('span')(({ theme }) => ({
  ...theme.typography.h6,
  lineHeight: 1,
  whiteSpace: 'nowrap',
  [theme.breakpoints.down('sm')]: { display: 'none' },
}))
