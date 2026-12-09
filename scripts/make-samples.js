// Gera os arquivos de exemplo usados pelo modo de teste (LLM_PROVIDER=mock)
import { writeFileSync } from 'node:fs'
import { crc32, deflateSync } from 'node:zlib'

const dir = new URL('../samples/', import.meta.url)

const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

// PNG 400x300 com faixas nas cores da Vonix
const width = 400
const height = 300
const raw = Buffer.alloc((width * 3 + 1) * height)
for (let y = 0; y < height; y++) {
  const row = y * (width * 3 + 1)
  const [r, g, b] = y < height / 3 ? [59, 155, 235] : y < (2 * height) / 3 ? [255, 255, 255] : [38, 50, 56]
  for (let x = 0; x < width; x++) raw.set([r, g, b], row + 1 + x * 3)
}
const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(width, 0)
ihdr.writeUInt32BE(height, 4)
ihdr.set([8, 2, 0, 0, 0], 8)
writeFileSync(new URL('imagem-teste.png', dir), Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw)),
  chunk('IEND', Buffer.alloc(0))
]))

// PDF de uma página com texto
const text = 'BT /F1 24 Tf 72 720 Td (Arquivo de teste - Agente de IA Vonix) Tj ET'
const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
  `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
]
let pdf = '%PDF-1.4\n'
const offsets = objects.map((obj, i) => {
  const offset = pdf.length
  pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
  return offset
})
const xref = pdf.length
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
writeFileSync(new URL('boleto-teste.pdf', dir), pdf, 'latin1')
