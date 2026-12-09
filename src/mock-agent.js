// Agente de teste sem IA (LLM_PROVIDER=mock): responde com cada tipo de mensagem conforme a
// palavra-chave digitada, para conferir no celular o envio e o recebimento de botões, menus,
// listas e arquivos. A saída tem o mesmo formato da do Claude e passa pelos mesmos limites.

const fold = (value) => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const msg = (fields) => ({ text: '', header: null, footer: null, media: null, options: null, ...fields })
const opt = (title, description = null) => ({ title, description })

const HELP = [
  'Modo de teste. Digite uma palavra:',
  '*botoes*, *menu*, *lista*, *pdf*, *imagem*, *tudo*,',
  '*atendente* (transfere para fila) ou *fim* (encerra).'
].join('\n')

const samples = (baseUrl) => ({
  pdf: msg({ type: 'MEDIA', text: 'Boleto de teste, vence dia 15', media: { url: `${baseUrl}/samples/boleto-teste.pdf`, file_name: 'boleto-teste.pdf' } }),
  imagem: msg({ type: 'MEDIA', text: 'Imagem de teste', media: { url: `${baseUrl}/samples/imagem-teste.png`, file_name: 'imagem-teste.png' } }),
  botoes: msg({ type: 'BUTTONS', header: '2a via', text: 'Como prefere receber o boleto?', footer: 'Teste Vonix', options: [opt('E-mail'), opt('WhatsApp'), opt('SMS')] }),
  menu: msg({
    type: 'MENU',
    header: 'Atendimento',
    text: 'Sobre o que você quer falar?',
    footer: 'Teste Vonix',
    options: [
      opt('Boleto', '2a via e vencimento'),
      opt('Suporte técnico', 'Internet lenta ou sem sinal'),
      opt('Planos', 'Conhecer ou trocar de plano'),
      opt('Cancelamento')
    ]
  }),
  lista: msg({ type: 'LIST', text: 'Documentos necessários:', options: [opt('RG'), opt('CPF'), opt('Comprovante de endereço')] })
})

// Descreve o que chegou do contato, para conferir como cada resposta é recebida
const describeReceived = (messages) => messages.map((m) => {
  const media = m.media ? ` [${m.media.mime_type || ''} ${m.media.file_name || ''}]`.replace(/\s+\]/, ']') : ''
  return `- ${m.type}${media}: ${m.text ? JSON.stringify(m.text) : '(sem texto)'}`
}).join('\n')

const findTool = (turn, type) => (turn.tools || []).find((t) => t.type === type)

export const createMockAgent = ({ config }) => async (turn) => {
  const baseUrl = config.publicBaseUrl.replace(/\/+$/, '')
  const s = samples(baseUrl)
  const said = fold(turn.text)
  const has = (...words) => words.some((w) => said.includes(w))
  const output = { messages: [], variables: [], tags: ['teste-mock'], exit: null }

  if (has('atendente', 'humano')) {
    const queue = findTool(turn, 'queue')
    output.messages.push(msg({ type: 'TEXT', text: queue ? `Vou te transferir para ${queue.name}.` : 'Nenhuma fila configurada como saída deste bloco.' }))
    if (queue) output.exit = { tool: queue.id, note: 'Teste do modo mock: transferência pedida pelo contato' }
  } else if (has('fim', 'tchau', 'encerrar')) {
    const finish = findTool(turn, 'finish')
    output.messages.push(msg({ type: 'TEXT', text: finish ? 'Encerrando o atendimento de teste. Até logo!' : 'Nenhuma saída de encerramento configurada neste bloco.' }))
    if (finish) output.exit = { tool: finish.id, note: null }
  } else if (has('tudo')) {
    output.messages.push(msg({ type: 'TEXT', text: 'Enviando um de cada tipo:' }), s.botoes, s.menu, s.lista, s.pdf, s.imagem)
  } else if (has('botao', 'botoes')) {
    output.messages.push(s.botoes)
  } else if (has('menu')) {
    output.messages.push(s.menu)
  } else if (has('lista')) {
    output.messages.push(s.lista)
  } else if (has('pdf', 'arquivo', 'boleto')) {
    output.messages.push(s.pdf)
  } else if (has('imagem', 'foto')) {
    output.messages.push(s.imagem)
  } else {
    output.messages.push(msg({ type: 'TEXT', text: `Recebi:\n${describeReceived(turn.messages || []) || '(nada)'}\n\n${HELP}` }))
  }

  // Grava a primeira variável de retorno, para testar a gravação no fluxo
  const [firstVar] = turn.return_variables || []
  if (firstVar) output.variables.push({ name: firstVar, value: `mock-${turn.turn_id.slice(0, 8)}` })

  return { output, usage: null, model: 'mock' }
}
