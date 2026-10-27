import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Pill = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'inline-block',
  padding: '0 6px',
  borderRadius: radius.pill,
  backgroundColor: theme.palette.background.raised,
  color: theme.palette.text.secondary,
  whiteSpace: 'nowrap',
}))
