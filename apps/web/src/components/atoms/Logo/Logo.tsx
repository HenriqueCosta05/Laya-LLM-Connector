import { memo } from 'react'
import type { ReactNode } from 'react'
import { createLink } from '@tanstack/react-router'

import { LogoLink, LogoMark, LogoText } from './Logo.style'

const LogoRouterLink = createLink(LogoLink)

export interface LogoProps {
  appName: string
  /** Replaces the default mark + app name, e.g. an <img> of the real logo. */
  mark?: ReactNode
}

/** Link to the home page: initial in a primary square + the app name. */
const Logo = memo(function Logo({ appName, mark }: LogoProps) {
  return (
    <LogoRouterLink to="/" aria-label={`${appName}, página inicial`}>
      {mark ?? (
        <>
          <LogoMark aria-hidden>{appName[0]}</LogoMark>
          <LogoText>{appName}</LogoText>
        </>
      )}
    </LogoRouterLink>
  )
})

export default Logo
