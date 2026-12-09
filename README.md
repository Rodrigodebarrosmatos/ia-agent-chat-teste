# vonix-ai-agent

Backend do bloco **Agente de IA** dos fluxos de chat do VonixCC. O VonixCC chama
`POST /vonix-ai-integration` a cada turno da conversa; este serviço repassa o turno ao
Claude e responde com as mensagens, variáveis, tags e a saída do bloco.

Contrato: [`docs-vonix-ai-agent.yml`](docs-vonix-ai-agent.yml), cópia de
https://blackbox.vonixcc.com.br/vonix-ai-agent.yml (documentação em `/v1/api-docs/agente-ia`).

## Como funciona

1. Confere o header `Authorization` com `Bearer $VONIX_AI_TOKEN` e responde 401 se não bater.
2. Monta o prompt: regras fixas do canal + instruções da empresa (`prompts/default.md`, ou
   `prompts/nodes/<node_id>.md` para um bloco específico) + contexto do turno (contato,
   variáveis, saídas disponíveis, histórico e mensagens novas).
3. Faz uma chamada ao Claude (`claude-opus-5-5`, effort `low`) com structured outputs, de modo que
   a resposta sempre volta no JSON esperado.
4. Converte para a resposta do VonixCC aplicando os limites da spec (10 mensagens, 3 botões,
   títulos de 20/24 caracteres, títulos repetidos, `exit.tool` existente, só `return_variables`).
   O que não dá para consertar é descartado e registrado no log, porque uma resposta inválida
   leva o chat inteiro para a saída Fallback.
5. Responde 200 (modo síncrono). A forma assíncrona (202 + `callback_url`) não está
   implementada: deixe a janela de callback do bloco em 0.

Detalhes:

- **Retentativa**: o VonixCC repete o turno com `X-Vonix-Attempt: 2` e o mesmo `turn_id`.
  O resultado fica em memória por 5 minutos e a retentativa o reaproveita, sem chamar o Claude de
  novo. Com mais de uma instância, troque esse cache por Redis ou similar.
- **Tempo**: o VonixCC espera até 30 s. A chamada ao Claude é cortada em `TURN_TIMEOUT_MS`
  (25 s), e então o serviço responde 504, o que leva o chat à saída Fallback.
- **Erros**: 429/503 do Claude viram 429/503 (o VonixCC tenta uma vez de novo se couber no tempo);
  recusa, resposta cortada ou outro erro viram 500 (saída Fallback).
- **Recusas**: o pedido usa `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`):
  se o classificador de segurança recusar, a API refaz o pedido num modelo de reserva.

## Rodar

Requer Node 22.9+.

```bash
npm install
cp .env.example .env   # preencha VONIX_AI_TOKEN e ANTHROPIC_API_KEY
npm run dev
```

Turno de teste:

```bash
curl -s localhost:3000/vonix-ai-integration \
  -H "Authorization: Bearer $VONIX_AI_TOKEN" -H 'Content-Type: application/json' \
  -H 'X-Vonix-Turn-Id: 5d3e7a90-1b2c-4d3e-8f90-a1b2c3d4e5f6' -H 'X-Vonix-Attempt: 1' \
  -d '{"turn_id":"5d3e7a90-1b2c-4d3e-8f90-a1b2c3d4e5f6","chat_id":1,"node_id":"node-1",
       "channel":"WHATSAPP","is_test":true,"contact":{"name":"Maria"},"text":"Oi",
       "messages":[{"type":"TEXT","text":"Oi"}],"history":[],"variables":{},
       "return_variables":["protocolo"],
       "tools":[{"id":"tq","type":"queue","name":"Financeiro","description":"Quando pedir 2a via de boleto"}]}'
```

No bloco Agente de IA, configure a URL pública deste serviço, o header de autorização com o
atalho Bearer e o mesmo valor de `VONIX_AI_TOKEN`, e use o botão **Testar requisição**.

## Retomar os testes no WhatsApp

```bash
cd ~/api-vonix/src/vonix-ai-agent
npm run tunnel
```

O script sobe o túnel do Cloudflare e o servidor e mostra a URL. **A URL muda a cada execução**:
cole a nova no bloco Agente de IA. Ctrl+C encerra tudo. Com o `.env` atual
(`LLM_PROVIDER=mock`, `VONIX_AI_TOKEN` vazio), o bloco fica sem header de autorização e a janela
de callback em 0.

Canais no VonixCC: `WHATSAPP` é a API oficial da Meta (botões, menus e listas chegam
interativos); `WHATSAPPAPI` é a conexão não oficial (chegam como texto numerado).

## Modo de teste sem IA

Com `LLM_PROVIDER=mock` o serviço não chama nenhuma IA: responde conforme a palavra digitada
pelo contato, para conferir no celular como cada tipo de mensagem chega.

| Contato digita | Resposta |
|---|---|
| `botoes` | BUTTONS com 3 opções |
| `menu` | MENU com 4 opções e descrições |
| `lista` | LIST com 3 itens |
| `pdf` | MEDIA com `samples/boleto-teste.pdf` |
| `imagem` | MEDIA com `samples/imagem-teste.png` |
| `tudo` | Um de cada tipo |
| `atendente` | Texto e saída pela primeira fila do bloco |
| `fim` | Texto e saída de encerramento do bloco |
| outro texto | Eco do que foi recebido (tipo, texto, arquivo), útil para ver como chega o toque num botão |

Os arquivos são servidos pelo próprio serviço em `/samples/`, então `PUBLIC_BASE_URL` precisa
ser o endereço público (o túnel). Para gerar os arquivos de novo: `node scripts/make-samples.js`.

## Configuração

| Variável | Padrão | Uso |
|---|---|---|
| `VONIX_AI_TOKEN` | obrigatório | Token configurado no bloco |
| `LLM_PROVIDER` | `claude` | `claude` ou `mock` (teste sem IA) |
| `PUBLIC_BASE_URL` | | Endereço público do serviço; obrigatório no modo mock |
| `ANTHROPIC_API_KEY` | | Credencial do Claude |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Modelo |
| `CLAUDE_EFFORT` | `low` | `low`, `medium` ou `high`; mais alto é mais lento |
| `TURN_TIMEOUT_MS` | `25000` | Prazo da chamada ao Claude |
| `PORT` | `3000` | Porta HTTP |
| `PROMPTS_DIR` | `./prompts` | Pasta das instruções |

## Testes

```bash
npm test
npm run lint
```
