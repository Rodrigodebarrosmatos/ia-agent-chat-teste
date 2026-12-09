import { loadConfig } from './config.js'
import { createMockAgent } from './mock-agent.js'
import { buildServer } from './server.js'

const config = loadConfig()

const agent = config.llmProvider === 'mock'
  ? createMockAgent({ config })
  : (await import('./agent.js')).createAgent({ config })

const app = buildServer({ config, agent })

try {
  await app.listen({ port: config.port, host: config.host })
  app.log.info({ provider: config.llmProvider }, 'agente pronto')
  if (!config.vonixToken) app.log.warn('VONIX_AI_TOKEN vazio: autenticação desligada, qualquer um com a URL pode chamar o serviço')
} catch (err) {
  app.log.error(err)
  process.exit(1)
}
