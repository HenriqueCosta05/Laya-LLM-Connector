import { styled } from '@mui/material/styles'

import { radius } from '#/global/theme'

export const Card = styled('article')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.25),
  padding: theme.spacing(2),
  borderRadius: radius.md,
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
}))

export const Head = styled('header')(({ theme }) => ({
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: theme.spacing(1),
  '& code': { ...theme.typography.code, color: theme.palette.text.secondary },
}))

export const Kind = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  padding: '1px 8px',
  borderRadius: radius.tag,
  backgroundColor: theme.palette.background.raised,
  color: theme.palette.text.secondary,
  whiteSpace: 'nowrap',
}))

export const Question = styled('p')(({ theme }) => ({
  ...theme.typography.body2,
  margin: 0,
  color: theme.palette.text.secondary,
}))

export const Verdict = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'baseline',
  flexWrap: 'wrap',
  gap: theme.spacing(1),
  '& > strong': { ...theme.typography.h4, overflowWrap: 'anywhere' },
}))

export const LowTag = styled('span')(({ theme }) => ({
  ...theme.typography.caption,
  padding: '1px 8px',
  borderRadius: radius.tag,
  backgroundColor: theme.palette.warning.surface,
  color: theme.palette.warning.ink,
  whiteSpace: 'nowrap',
}))

export const Meta = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.palette.text.secondary,
}))
