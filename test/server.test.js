import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildServer } from '../src/server.js'
import { AgentError } from '../src/agent.js'
import { sampleTurn } from './fixtures.js'

const config = { vonixToken: 'segredo', turnTimeoutMs: 1000 }

const okOutput = {
  messages: [{ type: 'TEXT', text: 'Qual é o número do contrato?', header: null, footer: null, media: null, options: null }],
  variables: [],
  tags: [],
  exit: null
}

const post = (app, { token = 'segredo', attempt = '1', body = sampleTurn() } = {}) => app.inject({
  method: 'POST',
  url: '/vonix-ai-integration',
  headers: { authorization: `Bearer ${token}`, 'x-vonix-turn-id': body.turn_id ?? '', 'x-vonix-attempt': attempt },
  payload: body
})

test('responde 401 com token errado, sem chamar o agente', async () => {
  let calls = 0
  const app = buildServer({ config, logger: false, agent: async () => { calls++ } })
  const res = await post(app, { token: 'outro' })
  assert.equal(res.statusCode, 401)
  assert.equal(calls, 0)
})

test('responde 200 com as mensagens do agente', async () => {
  const app = buildServer({ config, logger: false, agent: async () => ({ output: okOutput }) })
  const res = await post(app)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.json(), { messages: [{ type: 'TEXT', text: 'Qual é o número do contrato?' }] })
})

test('a retentativa com o mesmo turn_id não chama o Claude de novo', async () => {
  let calls = 0
  const app = buildServer({ config, logger: false, agent: async () => { calls++; return { output: okOutput } } })
  const first = await post(app)
  const second = await post(app, { attempt: '2' })
  assert.equal(calls, 1)
  assert.deepEqual(second.json(), first.json())
})

test('erro do agente devolve o status dele e libera a retentativa', async () => {
  let calls = 0
  const app = buildServer({
    config,
    logger: false,
    agent: async () => {
      calls++
      if (calls === 1) throw new AgentError('sobrecarga', 503)
      return { output: okOutput }
    }
  })
  assert.equal((await post(app)).statusCode, 503)
  assert.equal((await post(app, { attempt: '2' })).statusCode, 200)
})

test('corpo sem turn_id é recusado com 400', async () => {
  const app = buildServer({ config, logger: false, agent: async () => ({ output: okOutput }) })
  const body = sampleTurn()
  delete body.turn_id
  const res = await post(app, { body })
  assert.equal(res.statusCode, 400)
})
