// The question editor's model, shared by every client: an editable draft, its conversion to the
// AskRequest contract (with the same limits the portal and Laya enforce), JSON import/export and a
// pure reducer. Nothing here touches the DOM or React Native.
import type {
  Answer,
  AskRequest,
  NoulQuestion,
  Question,
  QuestionSet,
  QuestionType,
} from './api.gen.ts'
import type { Tone } from './domain.ts'

/* ---------- limits (mirror contracts/questions.schema.json and laya.serve) ---------- */

export const MAX_QUESTIONS = 64
export const MAX_CHOICE_OPTIONS = 100
export const MAX_SCORE_LEVELS = 32
export const MAX_STATE_CHARS = 50000
export const DEFAULT_THRESHOLD = 0.5

export const QUESTION_TYPES: readonly QuestionType[] = ['choice', 'score', 'noul']

export const QUESTION_TYPE_LABEL: Record<QuestionType, string> = {
  choice: 'Escolha',
  score: 'Escala',
  noul: 'Sim ou não',
}

export const QUESTION_TYPE_HELP: Record<QuestionType, string> = {
  choice: 'Uma opção entre várias, cada uma com o que significa.',
  score: 'Um nível numa escala ordenada, do mais baixo ao mais alto.',
  noul: 'Verdadeiro ou falso, com a probabilidade de verdadeiro.',
}

/* ---------- draft ---------- */

/** One criteria row. choice: option + meaning. score: level name + meaning (sent as "name: meaning"). */
export type DraftOption = { key: string; label: string; meaning: string }

export type DraftQuestion = {
  /** Stable identity for list rendering; never sent. */
  key: string
  id: string
  type: QuestionType
  instructions: string
  options: DraftOption[]
  /** noul only; both empty means no criteria. */
  noulFalse: string
  noulTrue: string
  threshold: number
}

export type StateMode = 'text' | 'json'

export type Draft = {
  stateMode: StateMode
  stateText: string
  /** In text mode, send the text as { [stateKey]: text }, as the hook and the MCP tools do. */
  stateKey: string | null
  questions: DraftQuestion[]
}

let sequence = 0
const nextKey = (): string => `k${++sequence}`

const option = (label = '', meaning = ''): DraftOption => ({
  key: nextKey(),
  label,
  meaning,
})

const DEFAULT_OPTIONS: Record<QuestionType, () => DraftOption[]> = {
  choice: () => [option(), option()],
  score: () => [option('baixo'), option('alto')],
  noul: () => [],
}

const uniqueId = (taken: Set<string>): string => {
  let n = taken.size + 1
  while (taken.has(`pergunta_${n}`)) n += 1
  return `pergunta_${n}`
}

export const newQuestion = (
  type: QuestionType,
  taken: Set<string> = new Set(),
): DraftQuestion => ({
  key: nextKey(),
  id: uniqueId(taken),
  type,
  instructions: '',
  options: DEFAULT_OPTIONS[type](),
  noulFalse: '',
  noulTrue: '',
  threshold: DEFAULT_THRESHOLD,
})

/**
 * A stored draft with fresh keys, or null when it is not a draft. Keys come from a per-session
 * counter, so keys saved by an earlier session would collide with the ones this one hands out.
 */
export const restoreDraft = (value: unknown): Draft | null => {
  if (typeof value !== 'object' || value === null) return null
  const d = value as Partial<Draft>
  if (
    (d.stateMode !== 'text' && d.stateMode !== 'json') ||
    typeof d.stateText !== 'string' ||
    !Array.isArray(d.questions)
  ) {
    return null
  }
  const questions = d.questions.filter(
    (q): q is DraftQuestion =>
      typeof q === 'object' &&
      QUESTION_TYPES.includes(q.type) &&
      Array.isArray(q.options),
  )
  return {
    stateMode: d.stateMode,
    stateText: d.stateText,
    stateKey: typeof d.stateKey === 'string' ? d.stateKey : null,
    questions: questions.map((q) => ({
      ...q,
      key: nextKey(),
      options: q.options.map((o) => ({ ...o, key: nextKey() })),
    })),
  }
}

export const emptyDraft = (): Draft => ({
  stateMode: 'text',
  stateText: '',
  stateKey: null,
  questions: [newQuestion('choice')],
})

/* ---------- contract <-> draft ---------- */

const splitLevel = (level: string): DraftOption => {
  const at = level.indexOf(':')
  return at === -1
    ? option(level.trim())
    : option(level.slice(0, at).trim(), level.slice(at + 1).trim())
}

const joinLevel = ({ label, meaning }: DraftOption): string =>
  meaning.trim() ? `${label.trim()}: ${meaning.trim()}` : label.trim()

export const questionToDraft = (
  id: string,
  question: Question,
  threshold = DEFAULT_THRESHOLD,
): DraftQuestion => {
  const base = {
    key: nextKey(),
    id,
    instructions: question.instructions,
    noulFalse: '',
    noulTrue: '',
    threshold,
  }
  switch (question.type) {
    case 'choice':
      return {
        ...base,
        type: 'choice',
        options: Object.entries(question.criteria).map(([label, meaning]) =>
          option(label, meaning),
        ),
      }
    case 'score':
      return {
        ...base,
        type: 'score',
        options: question.criteria.map(splitLevel),
      }
    case 'noul':
      return {
        ...base,
        type: 'noul',
        options: [],
        noulFalse: question.criteria?.false ?? '',
        noulTrue: question.criteria?.true ?? '',
      }
  }
}

const draftToQuestion = (q: DraftQuestion): Question => {
  const instructions = q.instructions.trim()
  switch (q.type) {
    case 'choice':
      return {
        type: 'choice',
        instructions,
        criteria: Object.fromEntries(
          q.options.map((o) => [o.label.trim(), o.meaning.trim()]),
        ),
      }
    case 'score':
      return { type: 'score', instructions, criteria: q.options.map(joinLevel) }
    case 'noul': {
      const noul: NoulQuestion = { type: 'noul', instructions }
      if (q.noulFalse.trim() || q.noulTrue.trim()) {
        noul.criteria = { false: q.noulFalse.trim(), true: q.noulTrue.trim() }
      }
      return noul
    }
  }
}

export const questionSetToDraft = (set: QuestionSet): Draft => ({
  stateMode: 'text',
  stateText: '',
  stateKey: set.state_key,
  questions: Object.entries(set.questions).map(([id, q]) =>
    questionToDraft(id, q, set.thresholds[id] ?? DEFAULT_THRESHOLD),
  ),
})

/* ---------- validation ---------- */

export type DraftIssue = {
  /** null for state-level and request-level issues. */
  questionKey: string | null
  message: string
}

type StateResult =
  | { ok: true; state: AskRequest['state'] }
  | { ok: false; message: string }

const stateChars = (state: AskRequest['state']): number =>
  typeof state === 'string' ? state.length : JSON.stringify(state).length

export const readState = (draft: Draft): StateResult => {
  if (draft.stateMode === 'text') {
    if (!draft.stateText.trim()) {
      return { ok: false, message: 'Escreva o texto que o Laya vai avaliar.' }
    }
    return {
      ok: true,
      state: draft.stateKey
        ? { [draft.stateKey]: draft.stateText }
        : draft.stateText,
    }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(draft.stateText)
  } catch (err) {
    return {
      ok: false,
      message: `JSON inválido: ${err instanceof Error ? err.message : String(err)}`,
    }
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return {
      ok: false,
      message: 'O state em JSON precisa ser um objeto ou uma lista de turnos.',
    }
  }
  return { ok: true, state: parsed as AskRequest['state'] }
}

const questionIssues = (q: DraftQuestion, duplicateIds: Set<string>): string[] => {
  const issues: string[] = []
  const id = q.id.trim()
  if (!id) issues.push('Dê um identificador à pergunta.')
  else if (duplicateIds.has(id)) issues.push(`O identificador "${id}" se repete.`)
  if (!q.instructions.trim()) issues.push('Escreva a pergunta (instructions).')
  if (q.threshold < 0 || q.threshold > 1 || Number.isNaN(q.threshold)) {
    issues.push('O limiar de confiança vai de 0 a 1.')
  }
  if (q.type === 'noul') return issues
  const noun = q.type === 'choice' ? 'opções' : 'níveis'
  const max = q.type === 'choice' ? MAX_CHOICE_OPTIONS : MAX_SCORE_LEVELS
  if (q.options.length < 2) issues.push(`Precisa de pelo menos 2 ${noun}.`)
  if (q.options.length > max) issues.push(`Aceita no máximo ${max} ${noun}.`)
  if (q.options.some((o) => !o.label.trim())) {
    issues.push(`Há ${noun} sem nome.`)
  }
  const labels = q.options.map((o) => o.label.trim()).filter(Boolean)
  if (q.type === 'choice' && new Set(labels).size !== labels.length) {
    issues.push('Há opções com o mesmo nome.')
  }
  return issues
}

/** The request to send, or every reason it cannot be sent yet. */
export const draftToRequest = (
  draft: Draft,
): { request: AskRequest | null; issues: DraftIssue[] } => {
  const issues: DraftIssue[] = []
  const state = readState(draft)
  if (!state.ok) issues.push({ questionKey: null, message: state.message })
  else if (stateChars(state.state) > MAX_STATE_CHARS) {
    issues.push({
      questionKey: null,
      message: `O state passa de ${MAX_STATE_CHARS} caracteres.`,
    })
  }
  if (!draft.questions.length) {
    issues.push({ questionKey: null, message: 'Adicione ao menos uma pergunta.' })
  }
  if (draft.questions.length > MAX_QUESTIONS) {
    issues.push({
      questionKey: null,
      message: `O Laya aceita no máximo ${MAX_QUESTIONS} perguntas por pedido.`,
    })
  }
  const ids = draft.questions.map((q) => q.id.trim())
  const duplicates = new Set(ids.filter((id, i) => id && ids.indexOf(id) !== i))
  for (const q of draft.questions) {
    for (const message of questionIssues(q, duplicates)) {
      issues.push({ questionKey: q.key, message })
    }
  }
  if (issues.length || !state.ok) return { request: null, issues }
  return {
    request: {
      state: state.state,
      questions: Object.fromEntries(
        draft.questions.map((q) => [q.id.trim(), draftToQuestion(q)]),
      ),
      thresholds: Object.fromEntries(
        draft.questions.map((q) => [q.id.trim(), q.threshold]),
      ),
    },
    issues,
  }
}

/* ---------- JSON import / export ---------- */

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isQuestion = (value: unknown): value is Question =>
  isRecord(value) &&
  typeof value.instructions === 'string' &&
  ((value.type === 'choice' && isRecord(value.criteria)) ||
    (value.type === 'score' && Array.isArray(value.criteria)) ||
    value.type === 'noul')

/**
 * A draft from pasted JSON: an AskRequest, or a raw /v1/systemone body ({ model, state, questions }).
 * `model` is ignored: the portal always uses the configured checkpoint.
 */
export const importRequest = (
  text: string,
): { draft: Draft } | { error: string } => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (err) {
    return {
      error: `JSON inválido: ${err instanceof Error ? err.message : String(err)}. Cole JSON puro (sem "const x =" nem "satisfies").`,
    }
  }
  if (!isRecord(parsed) || !isRecord(parsed.questions)) {
    return { error: 'Esperava um objeto com "state" e "questions".' }
  }
  const thresholds = isRecord(parsed.thresholds) ? parsed.thresholds : {}
  const questions: DraftQuestion[] = []
  for (const [id, q] of Object.entries(parsed.questions)) {
    if (!isQuestion(q)) {
      return {
        error: `A pergunta "${id}" não é choice, score ou noul com instructions e criteria válidos.`,
      }
    }
    const threshold = thresholds[id]
    questions.push(
      questionToDraft(
        id,
        q,
        typeof threshold === 'number' ? threshold : DEFAULT_THRESHOLD,
      ),
    )
  }
  const state = parsed.state
  return {
    draft: {
      stateMode: typeof state === 'string' ? 'text' : 'json',
      stateText:
        typeof state === 'string'
          ? state
          : state === undefined
            ? ''
            : JSON.stringify(state, null, 2),
      stateKey: null,
      questions,
    },
  }
}

export const exportRequest = (request: AskRequest): string =>
  JSON.stringify(request, null, 2)

/* ---------- reducer ---------- */

export type QuestionPatch = Partial<
  Pick<DraftQuestion, 'id' | 'instructions' | 'noulFalse' | 'noulTrue' | 'threshold'>
>

export type DraftAction =
  | { type: 'load'; draft: Draft }
  | { type: 'setStateMode'; mode: StateMode }
  | { type: 'setStateText'; text: string }
  | { type: 'addQuestion'; questionType: QuestionType }
  | { type: 'removeQuestion'; key: string }
  | { type: 'updateQuestion'; key: string; patch: QuestionPatch }
  | { type: 'changeType'; key: string; questionType: QuestionType }
  | { type: 'addOption'; key: string }
  | { type: 'updateOption'; key: string; optionKey: string; patch: Partial<Omit<DraftOption, 'key'>> }
  | { type: 'removeOption'; key: string; optionKey: string }
  | { type: 'moveOption'; key: string; optionKey: string; by: -1 | 1 }

const mapQuestion = (
  draft: Draft,
  key: string,
  change: (q: DraftQuestion) => DraftQuestion,
): Draft => ({
  ...draft,
  questions: draft.questions.map((q) => (q.key === key ? change(q) : q)),
})

export const draftReducer = (draft: Draft, action: DraftAction): Draft => {
  switch (action.type) {
    case 'load':
      return action.draft
    case 'setStateMode': {
      if (action.mode === draft.stateMode) return draft
      // Carry the text across: text -> JSON wraps it, so nothing typed is lost.
      const stateText =
        action.mode === 'json' && draft.stateText.trim()
          ? JSON.stringify(
              draft.stateKey
                ? { [draft.stateKey]: draft.stateText }
                : { text: draft.stateText },
              null,
              2,
            )
          : draft.stateText
      return { ...draft, stateMode: action.mode, stateText, stateKey: action.mode === 'json' ? null : draft.stateKey }
    }
    case 'setStateText':
      return { ...draft, stateText: action.text }
    case 'addQuestion':
      return {
        ...draft,
        questions: [
          ...draft.questions,
          newQuestion(action.questionType, new Set(draft.questions.map((q) => q.id))),
        ],
      }
    case 'removeQuestion':
      return { ...draft, questions: draft.questions.filter((q) => q.key !== action.key) }
    case 'updateQuestion':
      return mapQuestion(draft, action.key, (q) => ({ ...q, ...action.patch }))
    case 'changeType':
      return mapQuestion(draft, action.key, (q) => {
        if (q.type === action.questionType) return q
        // choice <-> score keep their rows; noul has none.
        const keepRows = q.type !== 'noul' && action.questionType !== 'noul'
        return {
          ...q,
          type: action.questionType,
          options: keepRows ? q.options : DEFAULT_OPTIONS[action.questionType](),
        }
      })
    case 'addOption':
      return mapQuestion(draft, action.key, (q) => ({ ...q, options: [...q.options, option()] }))
    case 'updateOption':
      return mapQuestion(draft, action.key, (q) => ({
        ...q,
        options: q.options.map((o) => (o.key === action.optionKey ? { ...o, ...action.patch } : o)),
      }))
    case 'removeOption':
      return mapQuestion(draft, action.key, (q) => ({
        ...q,
        options: q.options.filter((o) => o.key !== action.optionKey),
      }))
    case 'moveOption':
      return mapQuestion(draft, action.key, (q) => {
        const from = q.options.findIndex((o) => o.key === action.optionKey)
        const to = from + action.by
        if (from === -1 || to < 0 || to >= q.options.length) return q
        const options = [...q.options]
        const [moved] = options.splice(from, 1)
        if (moved) options.splice(to, 0, moved)
        return { ...q, options }
      })
  }
}

/* ---------- answers ---------- */

export const answerTone = (answer: Answer): Tone => (answer.low ? 'warn' : 'ok')

/** The level name of a score option text ("high: urgente" -> "high"). */
export const optionName = (text: string): string => {
  const at = text.indexOf(':')
  return at === -1 ? text : text.slice(0, at).trim()
}
