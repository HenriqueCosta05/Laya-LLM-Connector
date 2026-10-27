import { memo } from 'react'
import type { ReactNode } from 'react'
import IconButton from '@mui/material/IconButton'
import MenuIcon from '@mui/icons-material/Menu'

import Logo from '#/components/atoms/Logo/Logo'
import { Actions, HeaderBar, HeaderToolbar, Spacer } from './Header.style'

export interface HeaderProps {
  /** Replaces the default mark + app name. */
  logo?: ReactNode
  appName?: string
  /** Top-level navigation, after the logo. */
  nav?: ReactNode
  /** Right-hand slot (status, controls). */
  actions?: ReactNode
  /** Shows the hamburger button (mobile) when provided. */
  onMenuClick?: () => void
}

const Header = memo(function Header({
  logo,
  appName = 'Client',
  nav,
  actions,
  onMenuClick,
}: HeaderProps) {
  return (
    <HeaderBar position="fixed">
      <HeaderToolbar>
        {onMenuClick && (
          <IconButton
            edge="start"
            color="inherit"
            aria-label="Abrir navegação"
            onClick={onMenuClick}
            sx={{ display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
        )}
        <Logo appName={appName} mark={logo} />
        {nav}
        <Spacer />
        {actions && <Actions>{actions}</Actions>}
      </HeaderToolbar>
    </HeaderBar>
  )
})

export default Header
