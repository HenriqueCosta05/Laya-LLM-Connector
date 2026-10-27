import { createFileRoute } from '@tanstack/react-router'

import Ask from '#/views/Ask/Ask'

export const Route = createFileRoute('/perguntas')({ component: Ask })
