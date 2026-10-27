import { memo } from 'react'
import {
  formatConfidence,
  formatInt,
  formatPct,
  formatWhen,
} from '@laya/contracts'
import type { LowExample, Training } from '@laya/contracts'

import EmptyState from '#/components/atoms/EmptyState/EmptyState'
import { Facts, LowTag, Meta, Missing, Samples } from './TrainingSamples.style'

export interface TrainingSamplesProps {
  training: Training
  examples: LowExample[]
}

/** How much labelled data exists and which prompts the classifier was unsure about. */
const TrainingSamples = memo(function TrainingSamples({
  training,
  examples,
}: TrainingSamplesProps) {
  return (
    <>
      <Facts>
        <div>
          <dt>com alguma resposta incerta</dt>
          <dd>{formatInt(training.with_low)}</dd>
        </div>
        <div>
          <dt>dos rotulados</dt>
          <dd>{formatPct(training.with_low, training.classified)}</dd>
        </div>
        <div title="PRODUCT.md ainda não define quantos exemplos bastam para treinar">
          <dt>volume mínimo: limiar a definir</dt>
          <dd>?</dd>
        </div>
      </Facts>
      {examples.length ? (
        <Samples>
          {examples.map((ex) => (
            <li key={ex.ts}>
              {ex.excerpt ? (
                <q>{ex.excerpt}</q>
              ) : (
                <Missing>prompt não armazenado (store_prompt = false)</Missing>
              )}
              <Meta>
                <span>{formatWhen(ex.ts)}</span>
                {ex.low.map(([question, label, confidence]) => (
                  <LowTag key={question}>
                    {question} → {label} {formatConfidence(confidence)}
                  </LowTag>
                ))}
              </Meta>
            </li>
          ))}
        </Samples>
      ) : (
        <EmptyState title="Nenhum exemplo de baixa confiança.">
          Prompts em que alguma pergunta ficou abaixo do limiar do schema
          aparecem aqui, mascarados, para revisar antes de treinar.
        </EmptyState>
      )}
    </>
  )
})

export default TrainingSamples
