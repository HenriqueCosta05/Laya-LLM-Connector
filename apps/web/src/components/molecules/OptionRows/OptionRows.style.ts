import { styled } from '@mui/material/styles'

export const Rows = styled('ol')(({ theme }) => ({
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1),
}))

/** Name | meaning | controls; name and meaning stack on phones. */
export const Row = styled('li')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(1),
  alignItems: 'start',
  gridTemplateColumns: 'minmax(0, 1fr) auto',
  [theme.breakpoints.up('sm')]: {
    gridTemplateColumns: 'minmax(120px, 0.35fr) minmax(0, 1fr) auto',
  },
}))

export const Fields = styled('div')(({ theme }) => ({
  display: 'contents',
  [theme.breakpoints.down('sm')]: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
  },
}))

export const Controls = styled('div')({
  display: 'flex',
  alignItems: 'center',
  paddingTop: 4,
})

export const Footer = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.spacing(1),
  marginTop: theme.spacing(1),
  color: theme.palette.text.secondary,
}))
