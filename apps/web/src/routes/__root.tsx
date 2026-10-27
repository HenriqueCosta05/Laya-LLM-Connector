import {
  ClientOnly,
  HeadContent,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { useCallback } from 'react'
import CssBaseline from '@mui/material/CssBaseline'
import useMediaQuery from '@mui/material/useMediaQuery'
import { ThemeProvider } from '@mui/material/styles'

import NavTabs from '#/components/atoms/NavTabs/NavTabs'
import type { NavTab } from '#/components/atoms/NavTabs/NavTabs'
import DaemonBadge from '#/components/molecules/DaemonBadge/DaemonBadge'
import Header from '#/components/organisms/Header/Header'
import { HEADER_HEIGHT } from '#/components/organisms/Header/Header.style'
import { DAEMON_REFRESH_MS, portal } from '#/global/portal'
import { darkTheme, lightTheme } from '#/global/theme'
import { usePolling } from '#/hooks/usePolling'

const APP_NAME = 'Laya Connector'

// `to` is checked against the route tree: add a tab only after its route file exists.
const TABS: NavTab[] = [
  { label: 'Desempenho', to: '/' },
  { label: 'Perguntas', to: '/perguntas' },
]

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: APP_NAME },
    ],
    // No web fonts: the portal is offline-only and DESIGN.md uses system faces.
  }),
  shellComponent: RootDocument,
})

function AppShell({ children }: { children: React.ReactNode }) {
  const prefersLight = useMediaQuery('(prefers-color-scheme: light)')
  const loadDaemon = useCallback(
    (signal: AbortSignal) => portal.daemon(signal),
    [],
  )
  const daemon = usePolling(loadDaemon, DAEMON_REFRESH_MS)

  return (
    <ThemeProvider theme={prefersLight ? lightTheme : darkTheme}>
      <CssBaseline />
      <Header
        appName={APP_NAME}
        nav={<NavTabs tabs={TABS} label="Seções do portal" />}
        actions={<DaemonBadge status={daemon.data} error={daemon.error} />}
      />
      <main style={{ minWidth: 0, paddingTop: HEADER_HEIGHT }}>{children}</main>
    </ThemeProvider>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // color-scheme lets the browser paint the canvas in the system's scheme before the app mounts.
    <html lang="pt-BR" style={{ colorScheme: 'light dark' }}>
      <head>
        <HeadContent />
      </head>
      <body>
        {/* Client-only: Emotion's prerendered <style> tags in <body> get moved to <head> before
            hydration, which React reports as a mismatch. The portal is local, so the JS is instant. */}
        <ClientOnly fallback={null}>
          <AppShell>{children}</AppShell>
        </ClientOnly>
        {/* Dev only: in production the floating button covers content. */}
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{ position: 'bottom-right' }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
