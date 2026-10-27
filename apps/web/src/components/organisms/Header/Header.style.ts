import AppBar from '@mui/material/AppBar'
import Toolbar from '@mui/material/Toolbar'
import { styled } from '@mui/material/styles'

export const HEADER_HEIGHT = 64

export const HeaderBar = styled(AppBar)(({ theme }) => ({
  backgroundColor: theme.palette.background.paper,
  color: theme.palette.text.primary,
  borderBottom: `1px solid ${theme.palette.divider}`,
  boxShadow: 'none',
  zIndex: theme.zIndex.drawer + 1,
}))

export const HeaderToolbar = styled(Toolbar)(({ theme }) => ({
  minHeight: HEADER_HEIGHT,
  gap: theme.spacing(1),
  [theme.breakpoints.up('sm')]: {
    minHeight: HEADER_HEIGHT,
    paddingInline: theme.spacing(3),
  },
}))

export const Spacer = styled('div')({ flexGrow: 1 })

export const Actions = styled('div')(({ theme }) => ({
  display: 'flex',
  alignItems: 'center',
  gap: theme.spacing(1),
}))
