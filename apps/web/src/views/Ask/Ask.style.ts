import { styled } from '@mui/material/styles'

import { HEADER_HEIGHT } from '#/components/organisms/Header/Header.style'
import { radius } from '#/global/theme'

/** Editor | answers from lg; stacked below, answers after the editor. */
export const Layout = styled('div')(({ theme }) => ({
  display: 'grid',
  gap: theme.spacing(2),
  gridTemplateColumns: 'minmax(0, 1fr)',
  alignItems: 'start',
  [theme.breakpoints.up('lg')]: {
    gridTemplateColumns: 'minmax(0, 7fr) minmax(0, 5fr)',
  },
}))

export const Column = styled('div')(({ theme }) => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(1.5),
  minWidth: 0,
}))

export const Sticky = styled(Column)(({ theme }) => ({
  scrollMarginTop: HEADER_HEIGHT + 16,
  [theme.breakpoints.up('lg')]: {
    position: 'sticky',
    top: HEADER_HEIGHT + 16,
    maxHeight: `calc(100vh - ${HEADER_HEIGHT + 32}px)`,
    overflowY: 'auto',
  },
}))

export const Toolbar = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.spacing(1),
  '& > .preset': { flex: '1 1 240px', minWidth: 0 },
}))

export const AddRow = styled('div')(({ theme }) => ({
  ...theme.typography.caption,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: theme.spacing(1),
  color: theme.palette.text.secondary,
}))

export const SendBar = styled('div')(({ theme }) => ({
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: theme.spacing(1, 2),
  padding: theme.spacing(1.5, 2),
  borderRadius: radius.md,
  backgroundColor: theme.palette.background.paper,
  border: `1px solid ${theme.palette.divider}`,
  [theme.breakpoints.up('lg')]: {
    position: 'sticky',
    bottom: theme.spacing(2),
  },
}))

export const Meta = styled('p')(({ theme }) => ({
  ...theme.typography.caption,
  margin: 0,
  color: theme.palette.text.secondary,
  display: 'flex',
  flexWrap: 'wrap',
  gap: theme.spacing(0.5, 1.5),
  '& b': { color: theme.palette.text.primary, fontWeight: 500 },
}))
