import type {
  ApiError,
  AskRequest,
  AskResult,
  DaemonStatus,
  QuestionSetList,
  Summary,
} from './api.gen.ts'

export const API_ROUTES = {
  summary: '/api/summary',
  daemon: '/api/daemon',
  questionSets: '/api/question-sets',
  ask: '/api/ask',
} as const

export class PortalError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'PortalError'
    this.status = status
  }
}

export type PortalClient = {
  summary: (signal?: AbortSignal) => Promise<Summary>
  daemon: (signal?: AbortSignal) => Promise<DaemonStatus>
  questionSets: (signal?: AbortSignal) => Promise<QuestionSetList>
  ask: (request: AskRequest, signal?: AbortSignal) => Promise<AskResult>
}

export type PortalClientOptions = {
  /** '' on the web (same origin as the portal); the portal URL elsewhere. */
  baseUrl?: string
  fetch?: typeof fetch
}

const isApiError = (body: unknown): body is ApiError =>
  typeof body === 'object' &&
  body !== null &&
  typeof (body as Record<string, unknown>).error === 'string'

const readError = async (response: Response): Promise<string> => {
  const body: unknown = await response.json().catch(() => null)
  return isApiError(body) ? body.error : response.statusText
}

export const createPortalClient = ({
  baseUrl = '',
  fetch: doFetch = globalThis.fetch,
}: PortalClientOptions = {}): PortalClient => {
  const call = async <T>(path: string, init: RequestInit): Promise<T> => {
    const response = await doFetch(baseUrl + path, {
      ...init,
      headers: { accept: 'application/json', ...init.headers },
    })
    if (!response.ok) {
      throw new PortalError(response.status, await readError(response))
    }
    return (await response.json()) as T
  }
  const get = <T>(path: string, signal?: AbortSignal) =>
    call<T>(path, { signal })

  return {
    summary: (signal) => get<Summary>(API_ROUTES.summary, signal),
    daemon: (signal) => get<DaemonStatus>(API_ROUTES.daemon, signal),
    questionSets: (signal) =>
      get<QuestionSetList>(API_ROUTES.questionSets, signal),
    // application/json is required by the portal: it keeps cross-site pages from posting.
    ask: (request, signal) =>
      call<AskResult>(API_ROUTES.ask, {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(request),
      }),
  }
}
