import { memo } from 'react'
import Table from '@mui/material/Table'
import TableBody from '@mui/material/TableBody'
import TableCell from '@mui/material/TableCell'
import TableHead from '@mui/material/TableHead'
import TableRow from '@mui/material/TableRow'
import { EMPTY, actionTone, formatSeconds, formatWhen } from '@laya/contracts'
import type { Recent } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import ToneDot from '#/components/atoms/ToneDot/ToneDot'
import { ActionTag, Excerpt, Scroll } from './RecentCalls.style'

export interface RecentCallsProps {
  rows: Recent[]
}

/** The newest hook calls, prompts masked and truncated by the portal. */
const RecentCalls = memo(function RecentCalls({ rows }: RecentCallsProps) {
  if (!rows.length) {
    return (
      <EmptyState title="O log está vazio.">
        Use o Claude Code com o hook ativo: cada prompt aparece aqui em
        segundos.
      </EmptyState>
    )
  }

  return (
    <Scroll>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Quando</TableCell>
            <TableCell>Ação</TableCell>
            <TableCell align="right">Latência</TableCell>
            <TableCell>Tier</TableCell>
            <TableCell>Prompt (mascarado)</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={`${r.ts}-${i}`}>
              <TableCell sx={{ whiteSpace: 'nowrap' }}>
                {formatWhen(r.ts)}
              </TableCell>
              <TableCell>
                <ActionTag>
                  <ToneDot tone={actionTone(r.action)} />
                  {r.action}
                </ActionTag>
              </TableCell>
              <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                {r.latency_ms === null ? '-' : formatSeconds(r.latency_ms)}
              </TableCell>
              <TableCell>{r.tier ?? '-'}</TableCell>
              <TableCell>
                <Excerpt title={r.excerpt ?? undefined}>
                  {r.excerpt ?? EMPTY}
                </Excerpt>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Scroll>
  )
})

export default RecentCalls
