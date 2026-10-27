import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Point, Summary } from '../src/api.gen.ts'
import {
  EMPTY,
  actionTone,
  actionsByDay,
  blocksAndErrors,
  bucketLabel,
  confidenceTone,
  daemonBadge,
  daemonTone,
  formatCount,
  formatConfidence,
  formatInt,
  formatMs,
  formatPct,
  formatWhen,
  grade,
  isSmallSample,
  kpis,
  niceMax,
  questionRows,
  shareRows,
  shortDay,
} from '../src/domain.ts'

const summary = (overrides: Partial<Summary> = {}): Summary => ({
  total: 120,
  bad_lines: 0,
  first: '2026-10-01T00:00:00+00:00',
  last: '2026-10-02T00:00:00+00:00',
  sessions: 3,
  actions: [
    ['inject', 80],
    ['fail_open', 10],
    ['block', 2],
  ],
  latency: {
    n: 100,
    timeout_ms: 1000,
    p50: 600,
    p90: 950,
    p99: null,
    max: null,
    over_timeout: 0,
    histogram: [],
  },
  daily: [],
  tiers: [],
  questions: {},
  training: { classified: 40, unique_prompts: 35, with_low: 5 },
  secrets: [],
  errors: [],
  low_examples: [],
  series: [],
  recent: [],
  generated: '2026-10-02T00:00:00+00:00',
  ...overrides,
})

test('daemonBadge: a portal error wins over any daemon status', () => {
  const status = { state: 'ok', detail: null, url: 'http://d' } as const
  assert.deepEqual(daemonBadge(status, new Error('fetch failed')), {
    label: 'Portal sem resposta',
    tone: 'bad',
    detail: 'fetch failed',
  })
})

test('daemonBadge: no status yet is a check in progress', () => {
  assert.deepEqual(daemonBadge(null, null), {
    label: 'Verificando o Laya…',
    tone: 'neutral',
    detail: null,
  })
})

test('daemonBadge: the detail falls back to the daemon URL', () => {
  assert.deepEqual(
    daemonBadge({ state: 'ok', detail: null, url: 'http://d' }, null),
    { label: 'Laya online', tone: 'ok', detail: 'http://d' },
  )
  assert.deepEqual(
    daemonBadge({ state: 'timeout', detail: 'slow', url: 'http://d' }, null),
    { label: 'Laya lento', tone: 'warn', detail: 'slow' },
  )
})

test('daemonTone: only ok and timeout are not bad', () => {
  assert.equal(daemonTone('ok'), 'ok')
  assert.equal(daemonTone('timeout'), 'warn')
  for (const state of ['auth', 'http', 'unavailable'] as const) {
    assert.equal(daemonTone(state), 'bad')
  }
})

test('actionTone: unknown actions are neutral', () => {
  assert.equal(actionTone('inject'), 'ok')
  assert.equal(actionTone('fail_open'), 'bad')
  assert.equal(actionTone('mystery'), 'neutral')
})

test('grade: thresholds are inclusive, null stays ungraded', () => {
  assert.equal(grade(null, 0.5, 0.9), null)
  assert.equal(grade(0.49, 0.5, 0.9), 'ok')
  assert.equal(grade(0.5, 0.5, 0.9), 'warn')
  assert.equal(grade(0.9, 0.5, 0.9), 'bad')
})

test('isSmallSample: below 20 observations', () => {
  assert.equal(isSmallSample(19), true)
  assert.equal(isSmallSample(20), false)
})

test('formatCount: singular only for exactly one', () => {
  assert.equal(formatCount(1, 'pergunta', 'perguntas'), '1 pergunta')
  assert.equal(formatCount(0, 'pergunta', 'perguntas'), '0 perguntas')
  assert.equal(formatCount(2, 'pergunta', 'perguntas'), '2 perguntas')
})

test('pt-BR number formatting', () => {
  assert.equal(formatInt(1234), '1.234')
  assert.equal(formatMs(null), EMPTY)
  assert.equal(formatMs(999), '999 ms')
  assert.equal(formatMs(1500), '1,50 s')
  assert.equal(formatPct(1, 3), '33%')
  assert.equal(formatPct(1, 0), EMPTY)
  assert.equal(formatConfidence(null), EMPTY)
  assert.equal(formatConfidence(0.5), '0,50')
})

test('formatWhen: empty and unparsable timestamps', () => {
  assert.equal(formatWhen(null), EMPTY)
  assert.equal(formatWhen(''), EMPTY)
  assert.equal(formatWhen('not a date'), 'not a date')
  assert.match(formatWhen('2026-10-01T12:00:00Z'), /^\d{2}\/\d{2},? \d{2}:\d{2}$/)
})

test('kpis: latency is graded against the timeout', () => {
  const byId = new Map(kpis(summary()).map((k) => [k.id, k]))
  const p50 = byId.get('p50')
  assert.equal(p50?.value, '0,60 s')
  assert.equal(p50?.note, '60% do timeout · n=100')
  assert.equal(p50?.tone, 'warn')
  assert.equal(byId.get('p90')?.tone, 'bad')
  assert.equal(byId.get('fail_open')?.value, '10%')
  assert.equal(byId.get('fail_open')?.tone, 'bad')
  assert.equal(byId.get('blocks')?.value, '2')
  assert.equal(byId.get('training')?.note, '35 prompts únicos')
})

test('kpis: no attempts means nothing to grade', () => {
  const s = summary({
    actions: [],
    latency: { ...summary().latency, n: 0, p50: null, p90: null },
  })
  const byId = new Map(kpis(s).map((k) => [k.id, k]))
  assert.equal(byId.get('p50')?.value, EMPTY)
  assert.equal(byId.get('p50')?.note, 'sem medições')
  assert.equal(byId.get('p50')?.tone, null)
  assert.equal(byId.get('p50')?.smallSample, false)
  assert.equal(byId.get('fail_open')?.value, EMPTY)
  assert.equal(byId.get('fail_open')?.note, 'nenhuma tentativa')
  assert.equal(byId.get('fail_open')?.smallSample, false)
})

test('kpis: a small sample is flagged once there are measurements', () => {
  const s = summary({ latency: { ...summary().latency, n: 5 } })
  const byId = new Map(kpis(s).map((k) => [k.id, k]))
  assert.equal(byId.get('p50')?.smallSample, true)
  assert.equal(byId.get('fail_open')?.smallSample, true)
})

test('shareRows: drops zeros, shares of the total, sizes relative to the top', () => {
  assert.deepEqual(
    shareRows([
      ['a', 3],
      ['b', 0],
      ['c', 1],
    ]),
    [
      { key: 'a', count: 3, share: 0.75, relative: 1 },
      { key: 'c', count: 1, share: 0.25, relative: 1 / 3 },
    ],
  )
  assert.deepEqual(shareRows([['a', 0]]), [])
})

test('blocksAndErrors: prefixes each source', () => {
  const s = summary({ secrets: [['aws', 2]], errors: [['timeout', 1]] })
  assert.deepEqual(blocksAndErrors(s), [
    ['segredo: aws', 2],
    ['fail_open: timeout', 1],
  ])
})

test('confidenceTone: bands at 0.5 and 0.75', () => {
  assert.equal(confidenceTone(null), 'neutral')
  assert.equal(confidenceTone(0.49), 'bad')
  assert.equal(confidenceTone(0.5), 'warn')
  assert.equal(confidenceTone(0.75), 'ok')
})

test('questionRows: least confident first, unknown confidence last', () => {
  const stats = (mean: number | null) => ({
    n: 1,
    low: 0,
    mean_confidence: mean,
    labels: [],
  })
  const s = summary({
    questions: { high: stats(0.9), none: stats(null), low: stats(0.2) },
  })
  assert.deepEqual(
    questionRows(s).map((r) => r.id),
    ['low', 'high', 'none'],
  )
})

test('actionsByDay: counts per day, oldest first, last N days only', () => {
  const point = (ts: string, action: string): Point => ({
    ts,
    action,
    latency_ms: null,
  })
  const series = [
    point('2026-10-03T01:00:00Z', 'inject'),
    point('2026-10-01T01:00:00Z', 'inject'),
    point('2026-10-03T02:00:00Z', 'inject'),
    point('2026-10-02T01:00:00Z', 'block'),
  ]
  assert.deepEqual(actionsByDay(series, 2), [
    { day: '2026-10-02', counts: { block: 1 } },
    { day: '2026-10-03', counts: { inject: 2 } },
  ])
})

test('shortDay: dd/mm', () => {
  assert.equal(shortDay('2026-10-03'), '03/10')
})

test('niceMax: rounds up to the step that fits six ticks', () => {
  assert.equal(niceMax(0), 0)
  assert.equal(niceMax(1400), 1500)
  assert.equal(niceMax(1600), 2000)
  assert.equal(niceMax(70000), 70000)
})

test('bucketLabel: bounds and the overflow bucket', () => {
  assert.equal(bucketLabel(500, 0), '≤0,5s')
  assert.equal(bucketLabel(null, 3000), '>3s')
})
