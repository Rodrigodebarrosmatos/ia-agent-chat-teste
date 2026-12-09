import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAgent } from '../src/agent.js'
import { sampleTurn } from './fixtures.js'

const config = { model: 'claude-opus-5-5', effort: 'low', turnTimeoutMs: 1000, promptsDir: new URL('../prompts/', import.meta.url).pathname }

const fakeClient = (message, sink = {}) => ({
  beta: { messages: { create: async (params) => { sink.params = params; return message } } }
})

test('envia o turno ao Claude com structured outputs e fallback e devolve o JSON', async () => {
  const sink = {}
  const output = { messages: [], variables: [], tags: [], exit: null }
  const agent = createAgent({
    config,
    client: fakeClient({ stop_reason: 'end_turn', model: 'claude-opus-5-5', usage: {}, content: [{ type: 'text', text: JSON.stringify(output) }] }, sink)
  })

  const result = await agent(sampleTurn())
  assert.deepEqual(result.output, output)
  assert.equal(sink.params.model, 'claude-opus-5-5')
  assert.equal(sink.params.output_config.format.type, 'json_schema')
  assert.equal(sink.params.fallbacks, 'default')
  const content = sink.params.messages[0].content
  assert.match(content, /id "tq" \(queue\) Financeiro/)
  assert.match(content, /Contato: Quero a 2a via do boleto/)
  assert.match(content, /Atendimento: Olá! Como posso ajudar\?/)
})

test('recusa do Claude vira erro 500 (saída Fallback do bloco)', async () => {
  const agent = createAgent({
    config,
    client: fakeClient({ stop_reason: 'refusal', stop_details: { category: 'cyber' }, content: [] })
  })
  await assert.rejects(agent(sampleTurn()), (err) => err.status === 500)
})
