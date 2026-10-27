import { memo, useCallback } from 'react'
import Alert from '@mui/material/Alert'
import Typography from '@mui/material/Typography'
import {
  ACTION_HELP,
  actionTone,
  blocksAndErrors,
  formatInt,
  formatPct,
  formatWhen,
  isKnownAction,
  kpis,
  questionRows,
  shareRows,
} from '@laya/contracts'
import type { Summary } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import KpiTile from '#/components/molecules/KpiTile/KpiTile'
import { KpiGrid } from '#/components/molecules/KpiTile/KpiTile.style'
import DailyActionsChart from '#/components/organisms/DailyActionsChart/DailyActionsChart'
import LatencyChart from '#/components/organisms/LatencyChart/LatencyChart'
import LatencyHistogram from '#/components/organisms/LatencyHistogram/LatencyHistogram'
import { Page, PageHeader } from '#/components/organisms/Page/Page.style'
import {
  Panel,
  PanelHeader,
  PanelTitle,
} from '#/components/organisms/Panel/Panel.style'
import QuestionsTable from '#/components/organisms/QuestionsTable/QuestionsTable'
import RecentCalls from '#/components/organisms/RecentCalls/RecentCalls'
import ShareList from '#/components/organisms/ShareList/ShareList'
import TrainingSamples from '#/components/organisms/TrainingSamples/TrainingSamples'
import { SUMMARY_REFRESH_MS, portal } from '#/global/portal'
import { usePolling } from '#/hooks/usePolling'
import { Cell, Context, Grid } from './Performance.style'

const timeFormat = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

function Section({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <Panel elevation={0}>
      <PanelHeader>
        <div>
          <PanelTitle>{title}</PanelTitle>
          {description && (
            <Typography variant="caption" color="text.secondary">
              {description}
            </Typography>
          )}
        </div>
      </PanelHeader>
      {children}
    </Panel>
  )
}

const countWithShare = (rows: Summary['actions']) => {
  const total = rows.reduce((sum, [, n]) => sum + n, 0)
  return (n: number) => `${formatInt(n)} · ${formatPct(n, total)}`
}

function Widgets({ s }: { s: Summary }) {
  const blocked = blocksAndErrors(s)

  return (
    <>
      <KpiGrid aria-label="Resumo">
        {kpis(s).map((kpi) => (
          <KpiTile key={kpi.id} kpi={kpi} />
        ))}
      </KpiGrid>
      <Grid>
        <Cell span={8} wide id="latencia">
          <Section
            title="Latência por chamada"
            description="em ordem cronológica"
          >
            <LatencyChart series={s.series} timeoutMs={s.latency.timeout_ms} />
          </Section>
        </Cell>
        <Cell span={4}>
          <Section
            title="Ações por dia"
            description="chamadas, últimos 14 dias com registro"
          >
            <DailyActionsChart series={s.series} />
          </Section>
        </Cell>
        <Cell span={4}>
          <Section title="Distribuição de latência">
            <LatencyHistogram latency={s.latency} />
          </Section>
        </Cell>
        <Cell span={4}>
          <Section title="Ações" description="total do período">
            {s.total ? (
              <ShareList
                data={shareRows(s.actions).map((r) => ({
                  label: r.key,
                  value: r.count,
                  tone: actionTone(r.key),
                  hint: isKnownAction(r.key) ? ACTION_HELP[r.key] : undefined,
                }))}
                formatValue={countWithShare(s.actions)}
              />
            ) : (
              <EmptyState title="Nenhuma chamada.">
                As ações do hook aparecem aqui.
              </EmptyState>
            )}
          </Section>
        </Cell>
        <Cell span={4}>
          <Section title="Bloqueios e falhas">
            {shareRows(blocked).length ? (
              <ShareList
                mono
                data={shareRows(blocked).map((r) => ({
                  label: r.key,
                  value: r.count,
                  tone: r.key.startsWith('segredo') ? 'info' : 'bad',
                }))}
                formatValue={countWithShare(blocked)}
              />
            ) : (
              <EmptyState title="Nada bloqueado e nenhuma falha.">
                Segredos colados e respostas fora do prazo aparecem aqui.
              </EmptyState>
            )}
          </Section>
          <Section
            title="Modelo sugerido"
            description="tier por prompt classificado"
          >
            {shareRows(s.tiers).length ? (
              <ShareList
                data={shareRows(s.tiers).map((r) => ({
                  label: r.key,
                  value: r.count,
                }))}
                formatValue={countWithShare(s.tiers)}
              />
            ) : (
              <EmptyState title="Nenhuma sugestão ainda.">
                Cada prompt classificado sugere um tier de modelo.
              </EmptyState>
            )}
          </Section>
        </Cell>
        <Cell span={7} wide id="confianca">
          <Section title="Confiança por pergunta" description="schema do hook">
            <QuestionsTable rows={questionRows(s)} />
          </Section>
        </Cell>
        <Cell span={5} wide id="treino">
          <Section title="Prontidão para fine-tuning">
            <TrainingSamples training={s.training} examples={s.low_examples} />
          </Section>
        </Cell>
        <Cell span={12} wide id="eventos">
          <Section
            title="Últimas chamadas"
            description={`${s.recent.length} mais recentes`}
          >
            <RecentCalls rows={s.recent} />
          </Section>
        </Cell>
      </Grid>
    </>
  )
}

/** Period covered, last refresh and skipped lines, under the page title. */
function SummaryContext({
  data,
  updatedAt,
}: {
  data: Summary | null
  updatedAt: Date | null
}) {
  return (
    <Context>
      {data?.first ? (
        <span>
          De <b>{formatWhen(data.first)}</b> a <b>{formatWhen(data.last)}</b>
        </span>
      ) : (
        data && <span>Sem registros</span>
      )}
      {updatedAt && (
        <span>
          Atualizado às <b>{timeFormat.format(updatedAt)}</b>
        </span>
      )}
      {data && data.bad_lines > 0 && (
        <span>{data.bad_lines} linhas ilegíveis ignoradas</span>
      )}
    </Context>
  )
}

/** The hook's health and the fine-tuning readiness, from the shadow log via /api/summary. */
const Performance = memo(function Performance() {
  const load = useCallback((signal: AbortSignal) => portal.summary(signal), [])
  const { data, error, updatedAt } = usePolling(load, SUMMARY_REFRESH_MS)

  return (
    <Page>
      <PageHeader>
        <Typography variant="h5" component="h1">
          Desempenho do hook
        </Typography>
        <SummaryContext data={data} updatedAt={updatedAt} />
      </PageHeader>
      {error && (
        <Alert severity={data ? 'warning' : 'error'}>
          {data
            ? `Última atualização falhou (${error.message}); mostrando os dados anteriores.`
            : `O portal não respondeu (${error.message}). Ele roda com uv run --script bin/laya_portal.py.`}
        </Alert>
      )}
      {data ? (
        <Widgets s={data} />
      ) : (
        !error && (
          <Typography variant="body2" color="text.secondary" role="status">
            Carregando o log…
          </Typography>
        )
      )}
    </Page>
  )
})

export default Performance
