# ia-agent-chat-teste

Backend de teste para o bloco **Agente de IA** dos fluxos de chat do VonixCC.

A cada turno da conversa, o VonixCC chama `POST /vonix-ai-integration` neste serviço. O
serviço responde com as mensagens a enviar ao contato (texto, botões, menu, lista, arquivo),
as variáveis e tags do fluxo e a saída do bloco (transferir para fila, outro fluxo, encerrar).

Há dois modos de resposta:

- **mock** (padrão para testes): respostas fixas por palavra-chave, sem IA e sem custo. Serve
  para conferir no celular como cada tipo de mensagem é enviado e recebido.
- **claude**: as respostas são geradas pelo Claude (API da Anthropic, paga à parte).

Contrato da integração: [`docs-vonix-ai-agent.yml`](docs-vonix-ai-agent.yml), cópia de
https://blackbox.vonixcc.com.br/vonix-ai-agent.yml (documentação em
https://blackbox.vonixcc.com.br/v1/api-docs/agente-ia).

## Onde funciona

| Canal no VonixCC | Conexão | Botões, menu e lista |
|---|---|---|
| `WHATSAPP` | **API oficial da Meta** (WhatsApp Cloud API) | Chegam **interativos** no celular ✅ |
| `WHATSAPPAPI` | Conexão não oficial | Chegam como **texto numerado**; o contato responde digitando |

Arquivos (PDF e imagem) e textos chegam nas duas. Para testar botões e listas de verdade, use o
número ligado à **API da Meta**. O canal de cada turno aparece no log do serviço (`channel`).

## O que precisa ter instalado

- **Node.js 22.9 ou mais novo** (`node -v`)
- **cloudflared**, para expor o serviço na internet durante o teste:
  ```bash
  brew install cloudflared
  ```
  O túnel rápido do Cloudflare não precisa de conta.
- Acesso ao VonixCC para editar um fluxo de chat com o bloco **Agente de IA**, ligado a um
  número de WhatsApp da API da Meta.

## Como usar

### 1. Instalar e configurar

```bash
git clone https://github.com/Rodrigodebarrosmatos/ia-agent-chat-teste.git
cd ia-agent-chat-teste
npm install
cp .env.example .env
```

Para o modo de teste, deixe no `.env`:

```bash
LLM_PROVIDER=mock
VONIX_AI_TOKEN=          # vazio = sem autenticação (aceito só no modo mock)
HOST=127.0.0.1           # o túnel acessa por localhost
```

### 2. Subir o serviço com o túnel

```bash
npm run tunnel
```

O script sobe o túnel do Cloudflare e o servidor e mostra a URL:

```
================================================================
 URL para o bloco Agente de IA:
   https://palavras-aleatorias.trycloudflare.com/vonix-ai-integration
================================================================
```

A URL **muda a cada execução**. Ctrl+C encerra o túnel e o servidor. O computador precisa ficar
ligado (sem dormir) durante o teste.

### 3. Configurar o bloco Agente de IA no fluxo

- **URL**: a URL mostrada pelo script.
- **Autorização**: nenhuma (no modo mock sem token).
- **Janela de callback**: **0**. O serviço só responde de forma síncrona.
- **Saídas**: para testar transferência e encerramento, ligue ao bloco uma saída de **fila** e
  uma de **encerrar**.

### 4. Testar pelo WhatsApp

Mande mensagem para o número do fluxo e digite uma das palavras:

| Contato digita | Resposta do serviço | O que conferir no celular |
|---|---|---|
| `botoes` | BUTTONS com 3 opções (E-mail, WhatsApp, SMS), cabeçalho e rodapé | 3 botões tocáveis |
| `menu` | MENU com 4 opções, 3 delas com descrição | Lista interativa com descrições |
| `lista` | LIST com 3 itens (RG, CPF, Comprovante de endereço) | Itens numerados |
| `pdf` | MEDIA com `boleto-teste.pdf` e legenda | PDF baixável com legenda |
| `imagem` | MEDIA com `imagem-teste.png` e legenda | Imagem com legenda |
| `tudo` | Um de cada tipo, em sequência (6 mensagens) | Todas chegam, na ordem |
| `atendente` | Texto e saída pela primeira **fila** ligada ao bloco | Chat transferido para a fila, com o resumo para o atendente |
| `fim` | Texto e saída de **encerramento** do bloco | Atendimento encerrado |
| qualquer outro texto | Eco do que chegou: tipo, texto e arquivo de cada mensagem | Como o toque num botão ou um anexo chega ao agente |

Depois de tocar num botão ou numa opção do menu, a próxima resposta (o eco) mostra como a
escolha chegou. Pela spec, chega o título da opção (por exemplo `TEXT: "WhatsApp"`), ou título e
descrição separados por quebra de linha no MENU.

Os arquivos de teste ficam em [`samples/`](samples) e são servidos pelo próprio serviço em
`/samples/`, pelo túnel, para o WhatsApp conseguir baixá-los. Para gerá-los de novo:
`node scripts/make-samples.js`.

Todo turno também grava a primeira variável de retorno do bloco com `mock-<id do turno>` e a tag
`teste-mock`, para testar a gravação no fluxo.

## Ver o que está acontecendo

O servidor escreve um log por turno com `channel`, `received` (tipos que chegaram), `sent`
(tipos respondidos), `exit` e `dropped` (o que foi descartado por violar os limites da spec).
Se uma mensagem não chegar no celular mas aparecer em `sent`, a resposta saiu correta e o
problema está na entrega do canal.

## Como o serviço funciona

1. Se `VONIX_AI_TOKEN` estiver preenchido, confere o header `Authorization: Bearer <token>` e
   responde 401 se não bater.
2. Gera a resposta: fixa (mock) ou pelo Claude.
3. Converte para o formato do VonixCC aplicando os limites da spec: até 10 mensagens, até 3
   botões (com mais, vira MENU), títulos de 20/24 caracteres, cabeçalho e rodapé de 60, sem títulos
   repetidos, só variáveis de `return_variables`, só saídas existentes no turno. Uma resposta fora
   dos limites faria o VonixCC mandar o chat para a saída Fallback.
4. Responde 200. A retentativa do VonixCC (`X-Vonix-Attempt: 2`, mesmo `turn_id`) recebe o mesmo
   resultado, guardado em memória por 5 minutos.

## Modo claude (IA de verdade)

```bash
LLM_PROVIDER=claude
VONIX_AI_TOKEN=<gere com: openssl rand -hex 32>   # obrigatório neste modo
ANTHROPIC_API_KEY=<chave do Claude Console>
```

- A chave é criada em https://platform.claude.com (API Keys) e a API é **cobrada por uso**,
  à parte de qualquer plano do claude.ai.
- Configure no bloco o header de autorização com o atalho **Bearer** e o mesmo token.
- As instruções do agente ficam em `prompts/default.md`. Para um bloco específico, crie
  `prompts/nodes/<node_id>.md`.
- Modelo padrão `claude-opus-5-5` com effort `low`, para responder dentro dos 30 s que o
  VonixCC espera. A chamada é cortada em `TURN_TIMEOUT_MS` (25 s) e o chat vai para a saída
  Fallback.
- Usa `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`): se o filtro de segurança
  recusar um pedido, a API refaz no modelo de reserva. Para trocar para o Haiku
  (`claude-haiku-5-5`), é preciso remover esse parâmetro em `src/agent.js`, que o Haiku não aceita.

## Configuração

| Variável | Padrão | Uso |
|---|---|---|
| `LLM_PROVIDER` | `claude` | `mock` (teste sem IA) ou `claude` |
| `VONIX_AI_TOKEN` | | Token do bloco; vazio desliga a autenticação (só no mock) |
| `PUBLIC_BASE_URL` | | Endereço público; o `npm run tunnel` preenche sozinho |
| `HOST` | `0.0.0.0` | Use `127.0.0.1` com o túnel |
| `PORT` | `3000` | Porta HTTP |
| `ANTHROPIC_API_KEY` | | Chave do Claude (modo claude) |
| `CLAUDE_MODEL` | `claude-opus-5-5` | Modelo |
| `CLAUDE_EFFORT` | `low` | `low`, `medium` ou `high`; mais alto é mais lento |
| `TURN_TIMEOUT_MS` | `25000` | Prazo da chamada ao Claude |
| `PROMPTS_DIR` | `./prompts` | Pasta das instruções do agente |

## Comandos

```bash
npm run tunnel   # túnel + servidor, para testar no WhatsApp
npm run dev      # só o servidor, recarregando ao salvar
npm start        # só o servidor
npm test         # testes
npm run lint     # lint (standard)
```

## Limitações

- Só modo síncrono: a forma assíncrona (202 + `callback_url`) não está implementada.
- O resultado guardado para a retentativa fica na memória do processo.
- O túnel é para teste: a URL é temporária e a máquina precisa ficar ligada. Para uso real,
  faça o deploy num endereço fixo (por exemplo Serverless/Lambda, como as outras APIs) e
  ligue o token.
- No modo mock sem token, qualquer pessoa com a URL do túnel consegue chamar o serviço (recebe
  só as respostas fixas).
