import { readFile } from 'node:fs/promises'
import Fastify from 'fastify'
import { isAuthorized } from './auth.js'
import { toVonixResponse } from './response.js'

const TURN_CACHE_TTL_MS = 5 * 60 * 1000

const SAMPLES = {
  'boleto-teste.pdf': 'application/pdf',
  'imagem-teste.png': 'image/png'
}

const turnSchema = {
  type: 'object',
  required: ['turn_id', 'chat_id', 'node_id', 'messages', 'tools'],
  properties: {
    turn_id: { type: 'string' },
    chat_id: { type: 'integer' },
    node_id: { type: 'string' },
    channel: { type: 'string' },
    is_test: { type: 'boolean' },
    messages: { type: 'array' },
    history: { type: 'array' },
    variables: { type: 'object' },
    return_variables: { type: 'array', items: { type: 'string' } },
    tools: { type: 'array' }
  }
}

export const buildServer = ({ config, agent, logger = true }) => {
  const app = Fastify({
    logger: logger && {
      redact: ['req.headers.authorization']
    },
    bodyLimit: 5 * 1024 * 1024
  })

  // A retentativa (X-Vonix-Attempt 2) traz o mesmo turn_id: reaproveita o resultado
  // ou a chamada ainda em andamento, para não chamar o Claude duas vezes.
  const turns = new Map()

  const runTurn = (turn, log) => {
    const cached = turns.get(turn.turn_id)
    if (cached) return cached

    const promise = (async () => {
      const started = Date.now()
      const { output, usage, model } = await agent(turn, { signal: AbortSignal.timeout(config.turnTimeoutMs) })
      const { response, dropped } = toVonixResponse(output, turn)
      log.info({
        turnId: turn.turn_id,
        chatId: turn.chat_id,
        nodeId: turn.node_id,
        isTest: turn.is_test,
        channel: turn.channel,
        received: (turn.messages || []).map((m) => m.type),
        sent: (response.messages || []).map((m) => m.type),
        model,
        ms: Date.now() - started,
        inputTokens: usage?.input_tokens,
        cacheReadTokens: usage?.cache_read_input_tokens,
        outputTokens: usage?.output_tokens,
        exit: response.exit?.tool,
        dropped: dropped.length ? dropped : undefined
      }, 'turno respondido')
      return response
    })()

    turns.set(turn.turn_id, promise)
    // Resultado com erro sai do cache logo, para a retentativa poder chamar de novo
    promise.catch(() => turns.delete(turn.turn_id))
    setTimeout(() => turns.delete(turn.turn_id), TURN_CACHE_TTL_MS).unref()
    return promise
  }

  app.get('/health', async () => ({ ok: true }))

  // Arquivos de exemplo do modo mock, baixados pelo canal (WhatsApp etc.) ao enviar MEDIA
  app.get('/samples/:file', async (req, reply) => {
    const type = SAMPLES[req.params.file]
    if (!type) return reply.code(404).send({ error: 'not found' })
    const body = await readFile(new URL(`../samples/${req.params.file}`, import.meta.url))
    return reply.type(type).header('cache-control', 'public, max-age=3600').send(body)
  })

  app.post('/vonix-ai-integration', { schema: { body: turnSchema } }, async (req, reply) => {
    if (config.vonixToken && !isAuthorized(req.headers.authorization, config.vonixToken)) {
      return reply.code(401).send({ error: 'unauthorized' })
    }

    try {
      return await runTurn(req.body, req.log)
    } catch (err) {
      const status = err.status || 500
      req.log.error({ err, turnId: req.body.turn_id, attempt: req.headers['x-vonix-attempt'] }, 'turno falhou')
      return reply.code(status).send({ error: err.message })
    }
  })

  return app
}
