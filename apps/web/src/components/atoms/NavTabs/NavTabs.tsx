import { memo } from 'react'
import { createLink } from '@tanstack/react-router'
import type { LinkProps } from '@tanstack/react-router'

import { List, TabLink } from './NavTabs.style'

const RouterTab = createLink(TabLink)

export interface NavTab {
  label: string
  to: LinkProps['to']
}

export interface NavTabsProps {
  tabs: NavTab[]
  /** Names the landmark for screen readers. */
  label: string
}

/** Top-level navigation as tabs; the router marks the current one with aria-current. */
const NavTabs = memo(function NavTabs({ tabs, label }: NavTabsProps) {
  return (
    <nav aria-label={label}>
      <List>
        {tabs.map((tab) => (
          <li key={tab.label}>
            <RouterTab to={tab.to} activeOptions={{ exact: true }}>
              {tab.label}
            </RouterTab>
          </li>
        ))}
      </List>
    </nav>
  )
})

export default NavTabs
