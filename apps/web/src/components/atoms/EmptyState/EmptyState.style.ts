import { styled } from '@mui/material/styles'

export const Box = styled('div')(({ theme }) => ({
  ...theme.typography.body2,
  color: theme.palette.text.secondary,
  padding: theme.spacing(2, 0),
  '& > strong': {
    display: 'block',
    color: theme.palette.text.primary,
    fontWeight: theme.typography.fontWeightMedium,
    marginBottom: theme.spacing(0.5),
  },
}))
