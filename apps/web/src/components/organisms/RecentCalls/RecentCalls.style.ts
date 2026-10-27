import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Scroll = styled('div')({ overflowX: 'auto' })

export const ActionTag = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'inline-flex',
  alignItems: 'center',
  gap: theme.spacing(0.75),
  padding: '1px 8px',
  borderRadius: radius.tag,
  backgroundColor: theme.palette.background.raised,
  color: theme.palette.text.secondary,
  whiteSpace: 'nowrap',
}))

export const Excerpt = styled('div')(({ theme }) => ({
  color: theme.palette.text.secondary,
  minWidth: 220,
  display: '-webkit-box',
  WebkitLineClamp: 2,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  overflowWrap: 'anywhere',
}))
