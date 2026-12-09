import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMockAgent } from '../src/mock-agent.js'
import { toVonixResponse } from '../src/response.js'
import { buildServer } from '../src/server.js'
import { sampleTurn } from './fixtures.js'

const config = { publicBaseUrl: 'https://teste.trycloudflare.com/', vonixToken: 't', turnTimeoutMs: 1000 }
const agent = createMockAgent({ config })

const reply = async (text) => {
  const turn = { ...sampleTurn(), text, messages: [{ type: 'TEXT', text }] }
  return toVonixResponse((await agent(turn)).output, turn)
}

test('"tudo" envia um de cada tipo, todos dentro dos limites', async () => {
  const { response, dropped } = await reply('Tudo')
  assert.deepEqual(response.messages.map((m) => m.type), ['TEXT', 'BUTTONS', 'MENU', 'LIST', 'MEDIA', 'MEDIA'])
  assert.equal(response.messages[4].media.url, 'https://teste.trycloudflare.com/samples/boleto-teste.pdf')
  assert.deepEqual(dropped, [])
})

test('cada palavra-chave envia o tipo certo', async () => {
  for (const [word, type] of [['botões', 'BUTTONS'], ['menu', 'MENU'], ['lista', 'LIST'], ['pdf', 'MEDIA'], ['imagem', 'MEDIA']]) {
    const { response } = await reply(word)
    assert.equal(response.messages[0].type, type, word)
  }
})

test('"atendente" sai pela fila e "fim" pela saída de encerramento', async () => {
  assert.equal((await reply('quero um atendente')).response.exit.tool, 'tq')
  assert.equal((await reply('fim')).response.exit.tool, 'te')
})

test('texto livre ecoa o que foi recebido e grava a variável de retorno', async () => {
  const { response } = await reply('WhatsApp')
  assert.match(response.messages[0].text, /TEXT: "WhatsApp"/)
  assert.deepEqual(Object.keys(response.variables), ['protocolo'])
})

test('sem token configurado, aceita a requisição sem Authorization', async () => {
  const app = buildServer({ config: { ...config, vonixToken: '' }, agent, logger: false })
  const res = await app.inject({ method: 'POST', url: '/vonix-ai-integration', payload: { ...sampleTurn(), text: 'menu' } })
  assert.equal(res.statusCode, 200)
  assert.equal(res.json().messages[0].type, 'MENU')
})

test('serve os arquivos de exemplo e recusa outros nomes', async () => {
  const app = buildServer({ config, agent, logger: false })
  const pdf = await app.inject({ url: '/samples/boleto-teste.pdf' })
  assert.equal(pdf.statusCode, 200)
  assert.equal(pdf.headers['content-type'], 'application/pdf')
  assert.equal((await app.inject({ url: '/samples/..%2Fpackage.json' })).statusCode, 404)
})
