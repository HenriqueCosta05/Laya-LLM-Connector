import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useTheme } from '@mui/material/styles'
import AddIcon from '@mui/icons-material/Add'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import SendIcon from '@mui/icons-material/Send'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import {
  QUESTION_TYPES,
  QUESTION_TYPE_LABEL,
  draftToRequest,
  emptyDraft,
  exportRequest,
  formatCount,
  formatInt,
  formatMs,
  questionSetToDraft,
  readState,
} from '@laya/contracts'
import type {
  AskRequest,
  Draft,
  DraftIssue,
  QuestionSet,
} from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import StateEditor from '#/components/molecules/StateEditor/StateEditor'
import AnswerCard from '#/components/organisms/AnswerCard/AnswerCard'
import ImportDialog from '#/components/organisms/ImportDialog/ImportDialog'
import { Page, PageHeader } from '#/components/organisms/Page/Page.style'
import {
  Panel,
  PanelHeader,
  PanelTitle,
} from '#/components/organisms/Panel/Panel.style'
import QuestionCard from '#/components/organisms/QuestionCard/QuestionCard'
import { useAsk } from '#/hooks/useAsk'
import type { AskState } from '#/hooks/useAsk'
import { useAskDraft } from '#/hooks/useAskDraft'
import { useQuestionSets } from '#/hooks/useQuestionSets'
import {
  AddRow,
  Column,
  Layout,
  Meta,
  SendBar,
  Sticky,
  Toolbar,
} from './Ask.style'

const CUSTOM = ''
const COPIED_MS = 2000

const hasWork = (draft: Draft): boolean =>
  draft.stateText.trim() !== '' ||
  draft.questions.some((q) => q.instructions.trim() !== '')

const issuesByQuestion = (
  issues: DraftIssue[],
): Map<string | null, string[]> => {
  const grouped = new Map<string | null, string[]>()
  for (const issue of issues) {
    grouped.set(issue.questionKey, [
      ...(grouped.get(issue.questionKey) ?? []),
      issue.message,
    ])
  }
  return grouped
}

/** The draft changed since the request on screen was sent. */
const isStale = (state: AskState, request: AskRequest | null): boolean =>
  state.status !== 'idle' &&
  JSON.stringify(state.request) !== JSON.stringify(request)

const presetHelp = (sets: QuestionSet[], preset: string): string =>
  sets.find((s) => s.name === preset)?.description ??
  'Os conjuntos vêm de schemas/*.json, os mesmos do hook e do MCP.'

const sendHint = (
  blocked: boolean,
  issueCount: number,
  questionCount: number,
): string =>
  blocked
    ? `${formatCount(issueCount, 'ajuste pendente', 'ajustes pendentes')} antes de enviar.`
    : `${formatCount(questionCount, 'pergunta', 'perguntas')} · Ctrl+Enter envia`

function Answers({ state, stale }: { state: AskState; stale: boolean }) {
  if (state.status === 'idle') {
    return (
      <EmptyState title="Nenhuma pergunta enviada ainda.">
        Monte o pedido e envie com o botão ou com Ctrl+Enter. As respostas
        aparecem aqui, com a confiança de cada uma.
      </EmptyState>
    )
  }
  if (state.status === 'loading') {
    return (
      <div role="status">
        <LinearProgress aria-label="Perguntando ao Laya" />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Perguntando ao Laya…
        </Typography>
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <Alert severity="error">
        {state.error.message}. Se o selo no topo diz que o Laya está offline,
        inicie o daemon com{' '}
        <code>uv run --script bin/laya_daemon.py start</code>.
      </Alert>
    )
  }

  const { request, result } = state
  const missing = Object.keys(request.questions).filter(
    (id) => !(id in result.answers),
  )
  return (
    <>
      <Meta>
        <span>
          Modelo <b>{result.model}</b>
        </span>
        <span>
          Respondeu em <b>{formatMs(result.latency_ms)}</b>
        </span>
        {result.usage.state_tokens !== null && (
          <span>
            <b>{formatInt(result.usage.state_tokens)}</b> tokens de state
          </span>
        )}
        {stale && <span>O rascunho mudou desde este envio.</span>}
      </Meta>
      {result.usage.truncated && (
        <Alert severity="warning">
          O state não coube inteiro no modelo
          {result.usage.truncated_questions.length > 0 &&
            ` (afetou ${result.usage.truncated_questions.join(', ')})`}
          : as respostas não viram o texto todo.
        </Alert>
      )}
      {missing.length > 0 && (
        <Alert severity="warning">
          Sem resposta para {missing.join(', ')}.
        </Alert>
      )}
      {Object.entries(result.answers).map(([id, answer]) => (
        <AnswerCard
          key={id}
          id={id}
          instructions={
            id in request.questions ? request.questions[id].instructions : ''
          }
          answer={answer}
        />
      ))}
    </>
  )
}

/** Compose a typed request (state + choice/score/noul questions), send it to Laya, read the answers. */
const Ask = memo(function Ask() {
  const [draft, dispatch] = useAskDraft()
  const [state, ask] = useAsk()
  const sets = useQuestionSets()
  const [preset, setPreset] = useState(CUSTOM)
  const [attempted, setAttempted] = useState(false)
  const [importing, setImporting] = useState(false)
  const [copied, setCopied] = useState(false)
  const answersRef = useRef<HTMLDivElement>(null)
  const theme = useTheme()

  const { request, issues } = useMemo(() => draftToRequest(draft), [draft])
  const grouped = useMemo(() => issuesByQuestion(issues), [issues])
  const stateError = useMemo(() => {
    const read = readState(draft)
    return read.ok ? null : read.message
  }, [draft])
  const stale = isStale(state, request)

  const send = useCallback(() => {
    setAttempted(true)
    if (request) void ask(request)
  }, [ask, request])

  // One column (below lg): the answers sit under a long editor, so bring them into view once
  // they arrive. Not on send: the panel is still short then, and the page cannot scroll to it.
  const settled = state.status === 'done' || state.status === 'error'
  useEffect(() => {
    const twoColumns = window.matchMedia(
      theme.breakpoints.up('lg').replace('@media ', ''),
    ).matches
    if (settled && !twoColumns) {
      answersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [settled, state, theme])

  const replaceDraft = (next: Draft) => {
    dispatch({ type: 'load', draft: next })
    setAttempted(false)
  }

  const choosePreset = (name: string) => {
    if (
      hasWork(draft) &&
      !window.confirm(
        'Substituir o rascunho atual pelas perguntas deste conjunto?',
      )
    ) {
      return
    }
    setPreset(name)
    const set = sets.find((s) => s.name === name)
    if (!set) {
      replaceDraft(emptyDraft())
      return
    }
    // Keep what was typed as state: switching question sets is about the questions.
    const next = questionSetToDraft(set)
    replaceDraft(
      draft.stateMode === 'text'
        ? { ...next, stateText: draft.stateText }
        : next,
    )
  }

  const copy = async () => {
    if (!request) return
    await navigator.clipboard.writeText(exportRequest(request))
    setCopied(true)
    setTimeout(() => setCopied(false), COPIED_MS)
  }

  const clear = () => {
    if (hasWork(draft) && !window.confirm('Apagar o rascunho?')) return
    setPreset(CUSTOM)
    replaceDraft(emptyDraft())
  }

  const blocked = attempted && issues.length > 0
  const shown = (key: string | null) =>
    attempted ? (grouped.get(key) ?? []) : []

  return (
    <Page>
      <PageHeader>
        <Typography variant="h5" component="h1">
          Perguntas ao Laya
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Monte um pedido tipado (state + perguntas choice, score ou noul) e
          veja como o Laya responde. Nada é gravado no log.
        </Typography>
      </PageHeader>
      <Layout>
        <Column
          as="form"
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault()
            send()
          }}
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault()
              send()
            }
          }}
        >
          <Toolbar>
            <TextField
              className="preset"
              select
              size="small"
              label="Conjunto de perguntas"
              value={preset}
              onChange={(e) => choosePreset(e.target.value)}
              helperText={presetHelp(sets, preset)}
            >
              <MenuItem value={CUSTOM}>Personalizado</MenuItem>
              {sets.map((s) => (
                <MenuItem key={s.name} value={s.name}>
                  {s.name}
                </MenuItem>
              ))}
            </TextField>
            <Button
              startIcon={<UploadFileIcon />}
              onClick={() => setImporting(true)}
            >
              Importar JSON
            </Button>
            <Button
              startIcon={<ContentCopyIcon />}
              onClick={() => void copy()}
              disabled={!request}
              title={
                request
                  ? 'Copia o pedido como JSON'
                  : 'Corrija o pedido para copiá-lo'
              }
            >
              {copied ? 'Copiado' : 'Copiar JSON'}
            </Button>
            <Button startIcon={<RestartAltIcon />} onClick={clear}>
              Limpar
            </Button>
          </Toolbar>

          <Panel elevation={0}>
            <PanelHeader>
              <PanelTitle>State</PanelTitle>
            </PanelHeader>
            <StateEditor
              mode={draft.stateMode}
              text={draft.stateText}
              stateKey={draft.stateKey}
              error={stateError}
              onModeChange={(mode) => dispatch({ type: 'setStateMode', mode })}
              onTextChange={(text) => dispatch({ type: 'setStateText', text })}
            />
          </Panel>

          {draft.questions.map((q) => (
            <QuestionCard
              key={q.key}
              question={q}
              issues={shown(q.key)}
              dispatch={dispatch}
            />
          ))}

          <AddRow>
            <span>Adicionar pergunta:</span>
            {QUESTION_TYPES.map((t) => (
              <Button
                key={t}
                size="small"
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={() =>
                  dispatch({ type: 'addQuestion', questionType: t })
                }
              >
                {QUESTION_TYPE_LABEL[t]}
              </Button>
            ))}
          </AddRow>

          <SendBar>
            <Typography
              variant="caption"
              color={blocked ? 'warning.main' : 'text.secondary'}
            >
              {sendHint(blocked, issues.length, draft.questions.length)}
            </Typography>
            <Button
              type="submit"
              variant="contained"
              endIcon={<SendIcon />}
              disabled={state.status === 'loading'}
            >
              Perguntar ao Laya
            </Button>
          </SendBar>
          {shown(null).length > 0 && (
            <Alert severity="warning">{shown(null).join(' ')}</Alert>
          )}
        </Column>

        <Sticky aria-live="polite" ref={answersRef}>
          <Panel elevation={0}>
            <PanelHeader>
              <PanelTitle>Respostas</PanelTitle>
            </PanelHeader>
            <Column>
              <Answers state={state} stale={stale} />
            </Column>
          </Panel>
        </Sticky>
      </Layout>
      <ImportDialog
        open={importing}
        onClose={() => setImporting(false)}
        onImport={(next) => {
          setImporting(false)
          setPreset(CUSTOM)
          replaceDraft(next)
        }}
      />
    </Page>
  )
})

export default Ask
