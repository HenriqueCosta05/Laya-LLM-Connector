import assert from 'node:assert/strict'
import { test } from 'node:test'

import { API_ROUTES, PortalError, createPortalClient } from '../src/client.ts'

type Call = { url: string; init: RequestInit }

const fakeFetch = (response: Response) => {
  const calls: Call[] = []
  const doFetch = async (input: RequestInfo | URL, init: RequestInit = {}) => {
    calls.push({ url: String(input), init })
    return response
  }
  return { calls, doFetch: doFetch as typeof fetch }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

test('GET routes prefix the base URL and ask for JSON', async () => {
  const { calls, doFetch } = fakeFetch(json({ state: 'ok' }))
  const client = createPortalClient({ baseUrl: 'http://localhost:7777', fetch: doFetch })
  assert.deepEqual(await client.daemon(), { state: 'ok' })
  assert.equal(calls[0]?.url, `http://localhost:7777${API_ROUTES.daemon}`)
  assert.deepEqual(calls[0]?.init.headers, { accept: 'application/json' })
})

test('ask POSTs the request as application/json', async () => {
  const { calls, doFetch } = fakeFetch(json({ answers: {} }))
  const client = createPortalClient({ fetch: doFetch })
  const request = { state: 'x', questions: {} }
  await client.ask(request as never)
  const init = calls[0]?.init
  assert.equal(calls[0]?.url, API_ROUTES.ask)
  assert.equal(init?.method, 'POST')
  assert.deepEqual(init?.headers, {
    accept: 'application/json',
    'content-type': 'application/json',
  })
  assert.equal(init?.body, JSON.stringify(request))
})

test('an API error body becomes a PortalError with its status', async () => {
  const { doFetch } = fakeFetch(json({ error: 'questions: missing' }, 422))
  const client = createPortalClient({ fetch: doFetch })
  await assert.rejects(client.ask({} as never), (err: unknown) => {
    assert.ok(err instanceof PortalError)
    assert.equal(err.status, 422)
    assert.equal(err.message, 'questions: missing')
    return true
  })
})

test('a non-JSON error falls back to the status text', async () => {
  const { doFetch } = fakeFetch(
    new Response('<html>', { status: 502, statusText: 'Bad Gateway' }),
  )
  const client = createPortalClient({ fetch: doFetch })
  await assert.rejects(client.summary(), { name: 'PortalError', message: 'Bad Gateway' })
})

test('the abort signal reaches fetch', async () => {
  const { calls, doFetch } = fakeFetch(json([]))
  const client = createPortalClient({ fetch: doFetch })
  const controller = new AbortController()
  await client.questionSets(controller.signal)
  assert.equal(calls[0]?.init.signal, controller.signal)
})
