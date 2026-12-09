import Anthropic from '@anthropic-ai/sdk'
import { agentOutputSchema } from './schema.js'
import { buildSystem, buildTurnContent, loadInstructions } from './prompt.js'

// Erro do agente com o status HTTP que o webhook deve devolver ao VonixCC
export class AgentError extends Error {
  constructor (message, status, cause) {
    super(message, { cause })
    this.status = status
  }
}

// 429 e 503 o VonixCC tenta de novo se couber no tempo; qualquer outro status leva à saída Fallback
const statusFor = (err) => {
  if (err instanceof Anthropic.RateLimitError) return 429
  if (err instanceof Anthropic.InternalServerError) return 503
  if (err instanceof Anthropic.APIConnectionTimeoutError) return 504
  if (err instanceof Anthropic.APIUserAbortError) return 504
  if (err instanceof Anthropic.APIConnectionError) return 503
  return 500
}

export const createAgent = ({ config, client = new Anthropic() }) => async (turn, { signal } = {}) => {
  const instructions = await loadInstructions(config.promptsDir, turn.node_id)

  let message
  try {
    message = await client.beta.messages.create({
      model: config.model,
      max_tokens: 16000,
      output_config: {
        effort: config.effort,
        format: { type: 'json_schema', schema: agentOutputSchema }
      },
      // Se o Claude recusar por segurança, a API refaz o pedido no modelo de reserva recomendado
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: buildSystem(instructions),
      messages: [{ role: 'user', content: buildTurnContent(turn) }]
    }, { signal, timeout: config.turnTimeoutMs, maxRetries: 1 })
  } catch (err) {
    throw new AgentError(`Falha ao chamar o Claude: ${err.message}`, statusFor(err), err)
  }

  if (message.stop_reason === 'refusal') {
    throw new AgentError(`Claude recusou o turno (${message.stop_details?.category ?? 'sem categoria'})`, 500)
  }
  if (message.stop_reason === 'max_tokens') {
    throw new AgentError('Resposta do Claude cortada em max_tokens', 500)
  }

  const text = message.content.find((block) => block.type === 'text')?.text
  try {
    return { output: JSON.parse(text), usage: message.usage, model: message.model }
  } catch (err) {
    throw new AgentError('Resposta do Claude não é JSON válido', 500, err)
  }
}
