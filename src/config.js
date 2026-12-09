const required = (name) => {
  const value = process.env[name]
  if (!value) throw new Error(`Variável de ambiente ${name} não definida`)
  return value
}

export const loadConfig = () => {
  const llmProvider = process.env.LLM_PROVIDER || 'claude'
  if (!['claude', 'mock'].includes(llmProvider)) throw new Error(`LLM_PROVIDER inválido: ${llmProvider}`)
  const port = Number(process.env.PORT || 3000)

  return {
    port,
    host: process.env.HOST || '0.0.0.0',
    // Token que você gera e configura no bloco Agente de IA com o atalho Bearer.
    // Vazio desliga a autenticação, o que só é aceito no modo mock (testes).
    vonixToken: llmProvider === 'mock' ? process.env.VONIX_AI_TOKEN || '' : required('VONIX_AI_TOKEN'),
    // claude chama a API do Claude; mock responde sem IA, para testar a integração
    llmProvider,
    // Endereço público deste serviço, usado nas URLs dos arquivos de exemplo do modo mock
    publicBaseUrl: llmProvider === 'mock' ? required('PUBLIC_BASE_URL') : process.env.PUBLIC_BASE_URL || `http://localhost:${port}`,
    model: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    // low mantém a resposta bem abaixo dos 30 s que o VonixCC espera
    effort: process.env.CLAUDE_EFFORT || 'low',
    // Tempo máximo do turno no nosso lado; o VonixCC corta em 30 s
    turnTimeoutMs: Number(process.env.TURN_TIMEOUT_MS || 25000),
    promptsDir: process.env.PROMPTS_DIR || new URL('../prompts/', import.meta.url).pathname
  }
}
