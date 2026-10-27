import Paper from '@mui/material/Paper'
import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

/**
 * Bordered surface for one section of a view. Render with `elevation={0}`:
 * depth comes from the border and the slate surface. Never nest panels.
 */
export const Panel = styled(Paper)(({ theme }) => ({
  padding: theme.spacing(2.5),
  borderRadius: radius.md,
  border: `1px solid ${theme.palette.divider}`,
  [theme.breakpoints.up('sm')]: { padding: theme.spacing(3) },
}))

/** Title (+ optional description) on the left, one action on the right. */
export const PanelHeader = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  flexWrap: 'wrap',
  gap: theme.spacing(1, 2),
  marginBottom: theme.spacing(2.5),
}))

export const PanelTitle = styled('h2')(({ theme }) => ({
  ...theme.typography.subtitle1,
  fontWeight: theme.typography.fontWeightMedium,
  margin: 0,
}))
