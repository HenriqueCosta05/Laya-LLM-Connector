// Presentation rules shared by every portal client (web, mobile): grading, tones, pt-BR
// formatting and derived views. Keep them here, never in an app, so the clients agree.
import type {
  Count,
  DaemonState,
  DaemonStatus,
  KnownAction,
  Point,
  QuestionStats,
  Summary,
} from './api.gen.ts'

export const KNOWN_ACTIONS: readonly KnownAction[] = [
  'inject',
  'warn',
  'skip',
  'block',
  'fail_open',
]

export const ACTION_HELP: Record<KnownAction, string> = {
  inject: 'dica injetada',
  warn: 'dica + aviso ao usuário',
  skip: 'ignorado (comando ou curto)',
  block: 'bloqueado por segredo',
  fail_open: 'Laya não respondeu a tempo',
}

/** Semantic tone of a value; each client maps it to its own token. */
export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'neutral' | 'accent'

const ACTION_TONE: Record<KnownAction, Tone> = {
  inject: 'ok',
  warn: 'warn',
  skip: 'neutral',
  block: 'info',
  fail_open: 'bad',
}

export const isKnownAction = (action: string): action is KnownAction =>
  (KNOWN_ACTIONS as readonly string[]).includes(action)

export const actionTone = (action: string): Tone =>
  isKnownAction(action) ? ACTION_TONE[action] : 'neutral'

export const DAEMON_LABEL: Record<DaemonState, string> = {
  ok: 'Laya online',
  auth: 'Chave recusada',
  http: 'Erro no daemon',
  timeout: 'Laya lento',
  unavailable: 'Laya offline',
}

export const daemonTone = (state: DaemonState): Tone =>
  state === 'ok' ? 'ok' : state === 'timeout' ? 'warn' : 'bad'

export type DaemonBadgeView = { label: string; tone: Tone; detail: string | null }

/** The daemon badge: the portal not answering beats any daemon state; no status yet is a check in progress. */
export const daemonBadge = (
  status: DaemonStatus | null,
  error: Error | null,
): DaemonBadgeView => {
  if (error) return { label: 'Portal sem resposta', tone: 'bad', detail: error.message }
  if (!status) return { label: 'Verificando o Laya…', tone: 'neutral', detail: null }
  return {
    label: DAEMON_LABEL[status.state],
    tone: daemonTone(status.state),
    detail: status.detail ?? status.url,
  }
}

/** Below this many observations a statistic is flagged as a small sample (display heuristic). */
export const SMALL_SAMPLE = 20

export const isSmallSample = (n: number): boolean => n < SMALL_SAMPLE

/** ok below `warn`, warn below `bad`, bad from there; null when there is nothing to grade. */
export const grade = (
  value: number | null,
  warn: number,
  bad: number,
): Exclude<Tone, 'info' | 'neutral' | 'accent'> | null => {
  if (value === null) return null
  return value >= bad ? 'bad' : value >= warn ? 'warn' : 'ok'
}

/* ---------- formatting (pt-BR) ---------- */

export const EMPTY = '…'
const integer = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const twoDecimals = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatInt = (n: number): string => integer.format(n)

/** `1 pergunta`, `3 perguntas`: a count with its noun in the right number. */
export const formatCount = (n: number, one: string, many: string): string =>
  `${n} ${n === 1 ? one : many}`

export const formatSeconds = (ms: number): string =>
  `${twoDecimals.format(ms / 1000)} s`

export const formatMs = (ms: number | null): string => {
  if (ms === null) return EMPTY
  return ms >= 1000 ? formatSeconds(ms) : `${integer.format(ms)} ms`
}

export const formatPct = (part: number, whole: number): string =>
  whole ? `${integer.format((100 * part) / whole)}%` : EMPTY

export const formatConfidence = (x: number | null): string =>
  x === null ? EMPTY : twoDecimals.format(x)

const whenFormat = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
})

/** Local date and time, dd/mm hh:mm; the raw string when it does not parse. */
export const formatWhen = (ts: string | null): string => {
  if (!ts) return EMPTY
  const moment = new Date(ts)
  return Number.isNaN(moment.getTime()) ? ts : whenFormat.format(moment)
}

/* ---------- derived views ---------- */

export type Kpi = {
  id: 'calls' | 'p50' | 'p90' | 'fail_open' | 'blocks' | 'training'
  title: string
  value: string
  note: string
  tone: Tone | null
  smallSample: boolean
}

const countOf = (rows: Count[], key: string): number =>
  rows.find(([label]) => label === key)?.[1] ?? 0

export const kpis = (s: Summary): Kpi[] => {
  const { latency } = s
  const attempted = latency.n
  const timeout = latency.timeout_ms
  const failOpen = countOf(s.actions, 'fail_open')
  const small = isSmallSample(attempted)
  const ofTimeout = (v: number | null): string =>
    v === null || !timeout
      ? 'sem medições'
      : `${formatPct(v, timeout)} do timeout · n=${attempted}`
  const latencyKpi = (id: 'p50' | 'p90', v: number | null): Kpi => ({
    id,
    title: `Latência ${id}`,
    value: v === null ? EMPTY : formatSeconds(v),
    note: ofTimeout(v),
    tone: grade(v === null || !timeout ? null : v / timeout, 0.6, 0.9),
    smallSample: v !== null && small,
  })

  return [
    {
      id: 'calls',
      title: 'Chamadas do hook',
      value: formatInt(s.total),
      note: `${s.sessions} sessões · ${attempted} classificações tentadas`,
      tone: null,
      smallSample: false,
    },
    latencyKpi('p50', latency.p50),
    latencyKpi('p90', latency.p90),
    {
      id: 'fail_open',
      title: 'Fail open',
      value: attempted ? formatPct(failOpen, attempted) : EMPTY,
      note: attempted
        ? `${failOpen} de ${attempted} tentativas`
        : 'nenhuma tentativa',
      tone: grade(attempted ? failOpen / attempted : null, 0.01, 0.05),
      smallSample: attempted > 0 && small,
    },
    {
      id: 'blocks',
      title: 'Bloqueios',
      value: formatInt(countOf(s.actions, 'block')),
      note: 'prompts com segredo barrados',
      tone: null,
      smallSample: false,
    },
    {
      id: 'training',
      title: 'Rótulos para treino',
      value: formatInt(s.training.classified),
      note: `${s.training.unique_prompts} prompts únicos`,
      tone: null,
      smallSample: false,
    },
  ]
}

export type ShareRow = {
  key: string
  count: number
  /** Share of the total, 0..1. */
  share: number
  /** Bar length relative to the largest row, 0..1. */
  relative: number
}

/** Non-zero rows with their share of the total and their size relative to the top row. */
export const shareRows = (rows: Count[]): ShareRow[] => {
  const present = rows.filter(([, n]) => n > 0)
  const total = present.reduce((sum, [, n]) => sum + n, 0)
  const top = Math.max(0, ...present.map(([, n]) => n))
  return present.map(([key, count]) => ({
    key,
    count,
    share: total ? count / total : 0,
    relative: top ? count / top : 0,
  }))
}

/** Secrets and fail_open errors in one list, as the legacy "Bloqueios e falhas" widget. */
export const blocksAndErrors = (s: Summary): Count[] => [
  ...s.secrets.map(([k, n]): Count => [`segredo: ${k}`, n]),
  ...s.errors.map(([k, n]): Count => [`fail_open: ${k}`, n]),
]

export const confidenceTone = (mean: number | null): Tone =>
  mean === null ? 'neutral' : mean < 0.5 ? 'bad' : mean < 0.75 ? 'warn' : 'ok'

export type QuestionRow = QuestionStats & { id: string }

/** Least confident first: the top rows are the fine-tuning candidates. Unknown confidence last. */
export const questionRows = (s: Summary): QuestionRow[] =>
  Object.entries(s.questions)
    .map(([id, q]) => ({ id, ...q }))
    .sort((a, b) => {
      if (a.mean_confidence === null) return b.mean_confidence === null ? 0 : 1
      if (b.mean_confidence === null) return -1
      return a.mean_confidence - b.mean_confidence
    })

export type DayActions = { day: string; counts: Partial<Record<string, number>> }

/** Calls per action for the last `days` days that have records, oldest first. */
export const actionsByDay = (series: Point[], days = 14): DayActions[] => {
  const byDay = new Map<string, Partial<Record<string, number>>>()
  for (const point of series) {
    const day = point.ts.slice(0, 10)
    const counts = byDay.get(day) ?? {}
    counts[point.action] = (counts[point.action] ?? 0) + 1
    byDay.set(day, counts)
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-days)
    .map(([day, counts]) => ({ day, counts }))
}

/** dd/mm from YYYY-MM-DD. */
export const shortDay = (day: string): string =>
  `${day.slice(8, 10)}/${day.slice(5, 7)}`

/** A round axis maximum at or above `value` (steps of 250 ms up to 10 s). */
export const niceMax = (value: number): number => {
  for (const step of [250, 500, 1000, 2000, 5000, 10000]) {
    if (value <= step * 6) return Math.ceil(value / step) * step
  }
  return value
}

/** Histogram bucket label: ≤0,5s for a bound, >3s for the overflow bucket. */
export const bucketLabel = (upper: number | null, previous: number): string => {
  const seconds = (ms: number) =>
    new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(ms / 1000)
  return upper === null ? `>${seconds(previous)}s` : `≤${seconds(upper)}s`
}
