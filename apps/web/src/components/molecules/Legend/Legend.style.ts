import { styled } from '@mui/material/styles'

export const List = styled('ul')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(0.5, 1.75),
  margin: theme.spacing(1, 0, 0),
  padding: 0,
  listStyle: 'none',
  color: theme.palette.text.secondary,
  '& > li': { display: 'flex', alignItems: 'center', gap: theme.spacing(0.75) },
}))
