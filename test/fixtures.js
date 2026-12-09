export const sampleTurn = () => ({
  turn_id: '5d3e7a90-1b2c-4d3e-8f90-a1b2c3d4e5f6',
  chat_id: 48213,
  node_id: 'node-9c1',
  channel: 'WHATSAPP',
  is_test: false,
  contact: { phone: '5511999990000', user_id: '', name: 'Maria' },
  text: 'Quero a 2a via do boleto',
  messages: [{ type: 'TEXT', text: 'Quero a 2a via do boleto', timestamp: '2026-10-14T15:20:00-03:00' }],
  history: [
    { direction: 'IN', type: 'TEXT', text: 'Oi', timestamp: '2026-10-14T15:10:00-03:00' },
    { direction: 'OUT', type: 'TEXT', text: 'Olá! Como posso ajudar?', timestamp: '2026-10-14T15:10:05-03:00' }
  ],
  variables: { cpf: '12345678900' },
  return_variables: ['protocolo'],
  tools: [
    { id: 'tq', type: 'queue', name: 'Financeiro', description: 'Quando o cliente pedir 2a via de boleto' },
    { id: 'te', type: 'finish', name: 'Encerrar', description: 'Quando o cliente se despedir' }
  ]
})
