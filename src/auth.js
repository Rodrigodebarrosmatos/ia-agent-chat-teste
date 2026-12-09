import { createHash, timingSafeEqual } from 'node:crypto'

const digest = (value) => createHash('sha256').update(value).digest()

// Compara o header Authorization com "Bearer <token>" em tempo constante
export const isAuthorized = (header, token) => {
  if (typeof header !== 'string') return false
  return timingSafeEqual(digest(header.trim()), digest(`Bearer ${token}`))
}
