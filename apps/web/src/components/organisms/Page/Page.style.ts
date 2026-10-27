import { styled } from '@mui/material/styles'

/** View container: centred column with the page gutter. */
export const Page = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(3),
  padding: theme.spacing(3, 2),
  maxWidth: 1400,
  marginInline: 'auto',
  [theme.breakpoints.up('sm')]: { padding: theme.spacing(4) },
}))

/** h1 plus one line of context under it. No eyebrow above the title. */
export const PageHeader = styled('header')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(0.5),
}))

/** Main grid for a view: one column, primary + aside from lg. */
export const PageGrid = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(2),
  gridTemplateColumns: 'minmax(0, 1fr)',
  [theme.breakpoints.up('lg')]: {
    gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)',
  },
}))
