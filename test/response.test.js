import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toVonixResponse } from '../src/response.js'
import { sampleTurn } from './fixtures.js'

const msg = (fields) => ({ header: null, footer: null, media: null, options: null, ...fields })

test('converte a saída completa para o formato do VonixCC', () => {
  const { response, dropped } = toVonixResponse({
    messages: [msg({ type: 'TEXT', text: 'Segue seu boleto' })],
    variables: [{ name: 'protocolo', value: 'A-991' }],
    tags: ['boleto-2via'],
    exit: { tool: 'tq', note: 'Cliente pediu 2a via' }
  }, sampleTurn())

  assert.deepEqual(response, {
    messages: [{ type: 'TEXT', text: 'Segue seu boleto' }],
    variables: { protocolo: 'A-991' },
    tags: ['boleto-2via'],
    exit: { tool: 'tq', note: 'Cliente pediu 2a via' }
  })
  assert.deepEqual(dropped, [])
})

test('saída vazia vira {}', () => {
  const { response } = toVonixResponse({ messages: [], variables: [], tags: [], exit: null }, sampleTurn())
  assert.deepEqual(response, {})
})

test('descarta variável fora de return_variables e exit desconhecido', () => {
  const { response, dropped } = toVonixResponse({
    messages: [],
    variables: [{ name: 'senha', value: 'x' }],
    tags: [''],
    exit: { tool: 'inventada', note: null }
  }, sampleTurn())
  assert.deepEqual(response, {})
  assert.deepEqual(dropped, ['variable:senha', 'exit:inventada'])
})

test('mais de 3 botões vira MENU e títulos repetidos são removidos', () => {
  const options = ['Boleto', 'boléto', 'Suporte', 'Planos', 'Cancelamento'].map((title) => ({ title, description: 'x' }))
  const { response } = toVonixResponse({
    messages: [msg({ type: 'BUTTONS', text: 'Assunto?', options })],
    variables: [],
    tags: [],
    exit: null
  }, sampleTurn())
  const [menu] = response.messages
  assert.equal(menu.type, 'MENU')
  assert.deepEqual(menu.options.map((o) => o.title), ['Boleto', 'Suporte', 'Planos', 'Cancelamento'])
})

test('aplica limites de botões, header e descrição', () => {
  const { response } = toVonixResponse({
    messages: [msg({
      type: 'BUTTONS',
      text: 'Como prefere receber?',
      header: 'h'.repeat(80),
      options: [{ title: 'Um título bem maior que vinte', description: 'some' }]
    })],
    variables: [],
    tags: [],
    exit: null
  }, sampleTurn())
  const [buttons] = response.messages
  assert.equal(buttons.header.length, 60)
  assert.equal(Array.from(buttons.options[0].title).length <= 20, true)
  assert.equal(buttons.options[0].description, undefined)
})

test('MEDIA sem URL http é descartada; com URL mantém legenda', () => {
  const { response } = toVonixResponse({
    messages: [
      msg({ type: 'MEDIA', text: 'x', media: { url: 'boleto.pdf', file_name: null } }),
      msg({ type: 'MEDIA', text: 'Vence dia 15', media: { url: 'https://files.acme.com/b.pdf', file_name: 'boleto.pdf' } })
    ],
    variables: [],
    tags: [],
    exit: null
  }, sampleTurn())
  assert.deepEqual(response.messages, [
    { type: 'MEDIA', media: { url: 'https://files.acme.com/b.pdf', file_name: 'boleto.pdf' }, text: 'Vence dia 15' }
  ])
})

test('opções vazias transformam a mensagem em TEXT e limita a 10 mensagens', () => {
  const messages = Array.from({ length: 12 }, (_, i) => msg({ type: 'MENU', text: `m${i}`, options: [] }))
  const { response } = toVonixResponse({ messages, variables: [], tags: [], exit: null }, sampleTurn())
  assert.equal(response.messages.length, 10)
  assert.deepEqual(response.messages[0], { type: 'TEXT', text: 'm0' })
})
