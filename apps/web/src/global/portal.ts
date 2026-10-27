import { createPortalClient } from '@laya/contracts'

/** Same origin: in production the portal serves this app; in dev rsbuild proxies /api to it. */
export const portal = createPortalClient()

/** How often the view refreshes; the portal only recomputes when the shadow logs change. */
export const SUMMARY_REFRESH_MS = 15_000
export const DAEMON_REFRESH_MS = 10_000
