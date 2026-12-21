import { describe, expect, it } from 'vitest'
import {
  fmtFechaHora,
  personalizar,
  SALUDO_DEFAULT,
  TOKEN_NOMBRE,
  waLink,
} from './mensajes-masivos'

describe('mensajes masivos', () => {
  it('personalizar reemplaza todas las ocurrencias del token', () => {
    const msg = `Hola ${TOKEN_NOMBRE}, chau ${TOKEN_NOMBRE}`
    expect(personalizar(msg, 'Ana')).toBe('Hola Ana, chau Ana')
    expect(personalizar('sin token', 'Ana')).toBe('sin token')
    expect(SALUDO_DEFAULT).toContain(TOKEN_NOMBRE)
  })

  it('waLink limpia el celular a dígitos y encodea el texto', () => {
    const link = waLink('+54 9 11-1234 5678', 'hola mundo & más')
    expect(link).toContain('https://wa.me/5491112345678?text=')
    expect(link).toContain(encodeURIComponent('hola mundo & más'))
  })

  it('fmtFechaHora tolera nulos e inválidos', () => {
    expect(fmtFechaHora(null)).toBe('—')
    expect(fmtFechaHora('no-fecha')).toBe('no-fecha')
    expect(fmtFechaHora('2026-05-20T10:30:00')).not.toBe('—')
  })
})
