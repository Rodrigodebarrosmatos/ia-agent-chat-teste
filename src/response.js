// Converte a saída do Claude na resposta do VonixCC, aplicando os limites da spec
// (ResponseMessage, ResponseOption, Exit). O VonixCC recusa a resposta inteira se um limite
// for violado, então aqui o que dá para consertar é consertado e o resto é descartado.

const MAX_MESSAGES = 10
const OPTION_TYPES = new Set(['BUTTONS', 'MENU', 'LIST'])
const MAX_OPTIONS = { BUTTONS: 3, MENU: 10, LIST: 10 }
const MAX_TITLE = { BUTTONS: 20, MENU: 24 }

const cut = (value, max) => {
  if (typeof value !== 'string') return ''
  const chars = Array.from(value.trim())
  return chars.length > max ? chars.slice(0, max).join('').trim() : chars.join('')
}

const length = (value) => Array.from(value).length

const foldTitle = (title) => title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const isHttpUrl = (value) => {
  try {
    const { protocol } = new URL(value)
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

const buildOptions = (type, options) => {
  const seen = new Set()
  const result = []
  for (const option of options || []) {
    const title = MAX_TITLE[type] ? cut(option.title, MAX_TITLE[type]) : cut(option.title, 200)
    if (!title || seen.has(foldTitle(title))) continue
    seen.add(foldTitle(title))
    const item = { title }
    const description = type === 'MENU' && cut(option.description, 72)
    if (description) item.description = description
    result.push(item)
  }
  return result
}

// Tamanho da mensagem montada como texto com as opções numeradas
const assembledLength = (msg) => {
  const lines = [msg.header, msg.text, ...msg.options.map((o, i) =>
    `${i + 1}. ${o.title}${o.description ? ` - ${o.description}` : ''}`), msg.footer]
  return length(lines.filter(Boolean).join('\n'))
}

const fitText = (msg, limit, measure) => {
  const excess = measure(msg) - limit
  if (excess > 0) msg.text = cut(msg.text, Math.max(length(msg.text) - excess, 0))
}

const buildMessage = (raw) => {
  let type = raw.type
  if (type === 'MEDIA') {
    const url = raw.media && typeof raw.media.url === 'string' ? raw.media.url.trim() : ''
    if (!isHttpUrl(url)) return null
    const msg = { type, media: { url } }
    const fileName = cut(raw.media.file_name, 200)
    if (fileName) msg.media.file_name = fileName
    const caption = cut(raw.text, 1024)
    if (caption) msg.text = caption
    return msg
  }

  const text = cut(raw.text, 4096)
  if (!text) return null
  if (!OPTION_TYPES.has(type)) return { type: 'TEXT', text }

  // Mais de 3 botões vira MENU, que aceita até 10
  if (type === 'BUTTONS' && (raw.options || []).length > MAX_OPTIONS.BUTTONS) type = 'MENU'
  const options = buildOptions(type, raw.options).slice(0, MAX_OPTIONS[type])
  if (!options.length) return { type: 'TEXT', text }

  const msg = { type, text, options }
  const header = cut(raw.header, 60)
  const footer = cut(raw.footer, 60)
  if (header) msg.header = header
  if (footer) msg.footer = footer

  if (type === 'BUTTONS') {
    fitText(msg, 1024, (m) => length([m.header, m.text, m.footer].filter(Boolean).join('\n')))
  }
  fitText(msg, 4096, assembledLength)
  return msg.text ? msg : null
}

export const toVonixResponse = (output, turn) => {
  const dropped = []
  const response = {}

  const messages = (output.messages || []).map(buildMessage).filter(Boolean).slice(0, MAX_MESSAGES)
  if (messages.length !== (output.messages || []).length) dropped.push('messages')
  if (messages.length) response.messages = messages

  const allowed = new Set(turn.return_variables || [])
  const variables = {}
  for (const { name, value } of output.variables || []) {
    if (allowed.has(name) && typeof value === 'string') variables[name] = value
    else dropped.push(`variable:${name}`)
  }
  if (Object.keys(variables).length) response.variables = variables

  const tags = [...new Set((output.tags || []).map((t) => cut(t, 100)).filter(Boolean))]
  if (tags.length) response.tags = tags

  if (output.exit) {
    const toolIds = new Set((turn.tools || []).map((t) => t.id))
    if (toolIds.has(output.exit.tool)) {
      response.exit = { tool: output.exit.tool }
      const note = cut(output.exit.note, 2000)
      if (note) response.exit.note = note
    } else {
      dropped.push(`exit:${output.exit.tool}`)
    }
  }

  return { response, dropped }
}
