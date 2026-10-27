import { memo } from 'react'
import {
  QUESTION_TYPE_LABEL,
  answerTone,
  formatConfidence,
  formatPct,
} from '@laya/contracts'
import type { Answer } from '@laya/contracts'

import ConfidenceBar from '#/components/atoms/ConfidenceBar/ConfidenceBar'
import ShareList from '#/components/organisms/ShareList/ShareList'
import {
  Card,
  Head,
  Kind,
  LowTag,
  Meta,
  Question,
  Verdict,
} from './AnswerCard.style'

export interface AnswerCardProps {
  id: string
  /** The question as it was asked, for context. */
  instructions: string
  answer: Answer
}

const PROBABILITY_SCALE = 1000

/** Laya's answer to one question: the verdict, how sure it is, and every option's probability. */
const AnswerCard = memo(function AnswerCard({
  id,
  instructions,
  answer,
}: AnswerCardProps) {
  const detail =
    answer.type === 'score'
      ? `nível esperado ${formatConfidence(answer.value)} (0 = mais baixo, 1 = mais alto)`
      : answer.type === 'noul'
        ? `P(verdadeiro) = ${formatConfidence(answer.value)}`
        : null

  return (
    <Card aria-label={`Resposta para ${id}`}>
      <Head>
        <code>{id}</code>
        <Kind>{QUESTION_TYPE_LABEL[answer.type]}</Kind>
      </Head>
      <Question>{instructions}</Question>
      <Verdict>
        <strong>{answer.label}</strong>
        {answer.low && (
          <LowTag
            title={`confiança abaixo do limiar ${formatConfidence(answer.threshold)}`}
          >
            baixa confiança · confira
          </LowTag>
        )}
      </Verdict>
      <ConfidenceBar
        value={answer.confidence}
        tone={answerTone(answer)}
        threshold={answer.threshold}
      />
      {detail && <Meta>{detail}</Meta>}
      <ShareList
        data={answer.probabilities.map(([label, p]) => ({
          label,
          // ShareList keys and scales by value; integers keep its bars exact.
          value: Math.round(p * PROBABILITY_SCALE),
          tone:
            label === answer.label ||
            (answer.type === 'score' && label.startsWith(`${answer.label}:`))
              ? answerTone(answer)
              : 'neutral',
        }))}
        formatValue={(v) => formatPct(v, PROBABILITY_SCALE)}
      />
    </Card>
  )
})

export default AnswerCard
