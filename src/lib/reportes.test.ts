import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ default: { get: vi.fn() } }))

const { fmtPesos, mensajeError } = await import('./reportes')

describe('fmtPesos', () => {
  it('formatea con separador de miles y 2 decimales', () => {
    expect(fmtPesos(1234567.89)).toContain('1.234.567,89')
    expect(fmtPesos(0)).toContain('0,00')
  })

  it('nulos/NaN dan —', () => {
    expect(fmtPesos(null)).toBe('—')
    expect(fmtPesos(undefined)).toBe('—')
    expect(fmtPesos(Number.NaN)).toBe('—')
  })
})

describe('mensajeError', () => {
  it('extrae el mensaje del backend (string o array) o usa el fallback', () => {
    const conMsg = { response: { data: { message: 'Falla X' } } }
    const conArr = { response: { data: { message: ['A', 'B'] } } }
    expect(mensajeError(conMsg, 'fallback')).toBe('Falla X')
    expect(mensajeError(conArr, 'fallback')).toBe('A, B')
    expect(mensajeError(new Error('boom'), 'fallback')).toBe('fallback')
    expect(mensajeError(null, 'fallback')).toBe('fallback')
  })
})
