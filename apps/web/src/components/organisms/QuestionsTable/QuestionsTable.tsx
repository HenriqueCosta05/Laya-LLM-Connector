import { Fragment, memo } from 'react'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { SMALL_SAMPLE, confidenceTone, formatPct } from '@laya/contracts'
import type { QuestionRow } from '@laya/contracts'

import ConfidenceBar from '#/components/atoms/ConfidenceBar/ConfidenceBar'
import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import { Labels, Note, Scroll, Tag } from './QuestionsTable.style'

export interface QuestionsTableProps {
  /** Already ordered least confident first (questionRows from @laya/contracts). */
  rows: QuestionRow[]
}

/** Mean confidence per hook question: the top rows are the fine-tuning candidates. */
const QuestionsTable = memo(function QuestionsTable({
  rows,
}: QuestionsTableProps) {
  if (!rows.length) {
    return (
      <EmptyState title="Nenhuma pergunta respondida ainda.">
        Quando o hook classificar um prompt, cada pergunta de{' '}
        <code>schemas/hook.json</code> aparece aqui com sua confiança média.
      </EmptyState>
    )
  }

  const fewest = Math.min(...rows.map((q) => q.n))

  return (
    <>
      <Scroll>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Pergunta</TableCell>
              <TableCell align="right">Respostas</TableCell>
              <TableCell>Confiança média</TableCell>
              <TableCell align="right">Baixa confiança</TableCell>
              <TableCell>Rótulos mais frequentes</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((q) => (
              <TableRow key={q.id}>
                <TableCell>
                  <code>{q.id}</code>
                </TableCell>
                <TableCell align="right">{q.n}</TableCell>
                <TableCell>
                  <ConfidenceBar
                    value={q.mean_confidence}
                    tone={confidenceTone(q.mean_confidence)}
                  />
                </TableCell>
                <TableCell align="right">
                  <Tag low={q.low > 0}>
                    {q.low ? `${q.low} · ${formatPct(q.low, q.n)}` : '0'}
                  </Tag>
                </TableCell>
                <TableCell>
                  <Labels>
                    {q.labels.slice(0, 3).map(([label, n], i) => (
                      <Fragment key={label}>
                        {i > 0 && ', '}
                        <b>{label}</b> {n}
                      </Fragment>
                    ))}
                  </Labels>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Scroll>
      <Note>
        Ordenadas da menor para a maior confiança: as primeiras linhas são as
        candidatas a fine-tuning.
        {fewest < SMALL_SAMPLE &&
          ` Com no máximo ${fewest} respostas por pergunta, as médias ainda oscilam muito.`}
      </Note>
    </>
  )
})

export default QuestionsTable
