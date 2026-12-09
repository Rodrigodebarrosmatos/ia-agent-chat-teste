// JSON Schema da saída do Claude (structured outputs). Todo campo é obrigatório e pode ser
// null, como o structured outputs exige; response.js converte para o formato do VonixCC.
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] })

const option = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'description'],
  properties: {
    title: { type: 'string' },
    description: nullable({ type: 'string' })
  }
}

const message = {
  type: 'object',
  additionalProperties: false,
  required: ['type', 'text', 'header', 'footer', 'media', 'options'],
  properties: {
    type: { type: 'string', enum: ['TEXT', 'MEDIA', 'BUTTONS', 'MENU', 'LIST'] },
    text: { type: 'string' },
    header: nullable({ type: 'string' }),
    footer: nullable({ type: 'string' }),
    media: nullable({
      type: 'object',
      additionalProperties: false,
      required: ['url', 'file_name'],
      properties: {
        url: { type: 'string' },
        file_name: nullable({ type: 'string' })
      }
    }),
    options: nullable({ type: 'array', items: option })
  }
}

export const agentOutputSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['messages', 'variables', 'tags', 'exit'],
  properties: {
    messages: { type: 'array', items: message },
    variables: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'value'],
        properties: {
          name: { type: 'string' },
          value: { type: 'string' }
        }
      }
    },
    tags: { type: 'array', items: { type: 'string' } },
    exit: nullable({
      type: 'object',
      additionalProperties: false,
      required: ['tool', 'note'],
      properties: {
        tool: { type: 'string' },
        note: nullable({ type: 'string' })
      }
    })
  }
}
