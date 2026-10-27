import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Scroll = styled('div')({ overflowX: 'auto' })

export const Tag = styled('span', {
  shouldForwardProp: (prop) => prop !== 'low',
})<{ low: boolean }>(({ theme, low }) => ({
  ...theme.typography.caption,
  display: 'inline-block',
  padding: '1px 8px',
  borderRadius: radius.tag,
  whiteSpace: 'nowrap',
  backgroundColor: low
    ? theme.palette.warning.surface
    : theme.palette.background.raised,
  color: low ? theme.palette.warning.ink : theme.palette.text.secondary,
}))

export const Labels = styled('span')(({ theme }) => ({
  color: theme.palette.text.secondary,
  '& b': { color: theme.palette.text.primary, fontWeight: 500 },
}))

export const Note = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: theme.spacing(1.5, 0, 0),
  color: theme.palette.text.secondary,
}))
