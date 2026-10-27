import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  draftReducer,
  draftToRequest,
  emptyDraft,
  importRequest,
  newQuestion,
  questionSetToDraft,
  restoreDraft,
} from '../src/questions.ts'
import type { Draft } from '../src/questions.ts'

// The request from the conversation that asked for this editor, as plain JSON.
const PASTED = JSON.stringify({
  model: 'laya',
  state: {
    project: 'Refatoração arquitetural',
    requirements: ['Criar uma UI de integração entre Claude Code e Laya.'],
  },
  questions: {
    architecture: {
      type: 'choice',
      instructions: 'Qual arquitetura melhor atende aos requisitos do projeto?',
      criteria: { monorepo: 'Monorepo', multirepo: 'Repositórios separados', existing: 'Manter' },
    },
    dashboardRemoval: {
      type: 'noul',
      instructions: 'O dashboard legado pode ser removido?',
    },
  },
})

const imported = (): Draft => {
  const result = importRequest(PASTED)
  assert.ok('draft' in result, 'import failed')
  return result.draft
}

test('a pasted /v1/systemone body round-trips to the same questions, without the model', () => {
  const draft = imported()
  assert.equal(draft.stateMode, 'json')
  const { request, issues } = draftToRequest(draft)
  assert.deepEqual(issues, [])
  const original = JSON.parse(PASTED)
  assert.deepEqual(request?.questions, original.questions)
  assert.deepEqual(request?.state, original.state)
  assert.deepEqual(request?.thresholds, { architecture: 0.5, dashboardRemoval: 0.5 })
  assert.equal('model' in (request ?? {}), false)
})

test('TypeScript source is refused with a hint', () => {
  const result = importRequest('const request = { state: {} } satisfies LayaRequest;')
  assert.ok('error' in result && result.error.includes('JSON puro'))
})

test('a question without criteria for choice is refused on import', () => {
  const result = importRequest(JSON.stringify({ state: 'x', questions: { q: { type: 'choice', instructions: '?' } } }))
  assert.ok('error' in result && result.error.includes('"q"'))
})

test('score levels split on the first colon and join back', () => {
  const draft = importRequest(JSON.stringify({
    state: 'x',
    questions: { risk: { type: 'score', instructions: 'Risco?', criteria: ['trivial: one line', 'breaking: public API: yes'] } },
  }))
  assert.ok('draft' in draft)
  const options = draft.draft.questions[0]?.options ?? []
  assert.deepEqual(options.map((o) => [o.label, o.meaning]), [['trivial', 'one line'], ['breaking', 'public API: yes']])
  assert.deepEqual(draftToRequest(draft.draft).request?.questions.risk, {
    type: 'score', instructions: 'Risco?', criteria: ['trivial: one line', 'breaking: public API: yes'],
  })
})

test('issues name the question they belong to and block the request', () => {
  let draft = emptyDraft()
  const first = draft.questions[0]
  assert.ok(first)
  draft = draftReducer(draft, { type: 'addQuestion', questionType: 'noul' })
  const second = draft.questions[1]
  assert.ok(second)
  draft = draftReducer(draft, { type: 'updateQuestion', key: second.key, patch: { id: first.id } })
  const { request, issues } = draftToRequest(draft)
  assert.equal(request, null)
  const messages = issues.map((i) => `${i.questionKey === null ? 'state' : i.questionKey === first.key ? 'q1' : 'q2'}: ${i.message}`)
  assert.ok(messages.includes('state: Escreva o texto que o Laya vai avaliar.'))
  assert.ok(messages.some((m) => m.startsWith('q1: O identificador') && m.includes('se repete')))
  assert.ok(messages.includes('q1: Há opções sem nome.'))
  assert.ok(messages.includes('q2: Escreva a pergunta (instructions).'))
})

test('a question set sends its text under state_key, like the hook', () => {
  const draft = questionSetToDraft({
    name: 'task_kind', version: 1, description: '', state_key: 'request', classifiable: true,
    questions: { task_kind: { type: 'choice', instructions: 'Kind?', criteria: { bugfix: 'fix', feature: 'add' } } },
    thresholds: { task_kind: 0.6 },
  })
  const typed = draftReducer(draft, { type: 'setStateText', text: 'fix the crash' })
  const { request } = draftToRequest(typed)
  assert.deepEqual(request?.state, { request: 'fix the crash' })
  assert.deepEqual(request?.thresholds, { task_kind: 0.6 })
})

test('switching text to JSON keeps what was typed', () => {
  let draft = questionSetToDraft({
    name: 'h', version: 1, description: '', state_key: 'request', classifiable: false,
    questions: { ok: { type: 'noul', instructions: 'ok?' } }, thresholds: {},
  })
  draft = draftReducer(draft, { type: 'setStateText', text: 'olá' })
  draft = draftReducer(draft, { type: 'setStateMode', mode: 'json' })
  assert.deepEqual(JSON.parse(draft.stateText), { request: 'olá' })
  assert.equal(draft.stateKey, null)
})

test('choice <-> score keeps rows, noul drops them; moving a level reorders', () => {
  let draft: Draft = { stateMode: 'text', stateText: 'x', stateKey: null, questions: [newQuestion('score')] }
  const q = draft.questions[0]
  assert.ok(q)
  const [low, high] = q.options
  assert.ok(low && high)
  draft = draftReducer(draft, { type: 'moveOption', key: q.key, optionKey: high.key, by: -1 })
  assert.deepEqual(draft.questions[0]?.options.map((o) => o.label), ['alto', 'baixo'])
  draft = draftReducer(draft, { type: 'changeType', key: q.key, questionType: 'choice' })
  assert.equal(draft.questions[0]?.options.length, 2)
  draft = draftReducer(draft, { type: 'changeType', key: q.key, questionType: 'noul' })
  assert.equal(draft.questions[0]?.options.length, 0)
})

test('noul criteria are sent only when written', () => {
  let draft: Draft = { stateMode: 'text', stateText: 'x', stateKey: null, questions: [newQuestion('noul')] }
  const q = draft.questions[0]
  assert.ok(q)
  draft = draftReducer(draft, { type: 'updateQuestion', key: q.key, patch: { instructions: 'É urgente?' } })
  assert.deepEqual(draftToRequest(draft).request?.questions[q.id], { type: 'noul', instructions: 'É urgente?' })
  draft = draftReducer(draft, { type: 'updateQuestion', key: q.key, patch: { noulTrue: 'urgente' } })
  assert.deepEqual(draftToRequest(draft).request?.questions[q.id], {
    type: 'noul', instructions: 'É urgente?', criteria: { false: '', true: 'urgente' },
  })
})

test('a restored draft gets fresh keys and garbage is refused', () => {
  const draft = emptyDraft()
  const restored = restoreDraft(JSON.parse(JSON.stringify(draft)))
  assert.ok(restored)
  assert.notEqual(restored.questions[0]?.key, draft.questions[0]?.key)
  assert.deepEqual(restored.questions[0]?.id, draft.questions[0]?.id)
  assert.equal(restoreDraft({ stateMode: 'xml' }), null)
  assert.equal(restoreDraft('nope'), null)
})
