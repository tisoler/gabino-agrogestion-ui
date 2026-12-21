import { describe, expect, it, vi } from 'vitest'

vi.mock('./api', () => ({ default: { get: vi.fn() } }))

const { fmtPrecio, fmtPrecioInsumo } = await import('./moneda')

describe('fmtPrecio (valor guardado en pesos)', () => {
  it('en pesos muestra $; en USD divide por la cotización', () => {
    expect(fmtPrecio(1000, 'pesos', 1000)).toContain('$')
    expect(fmtPrecio(1000, 'pesos', 1000)).toContain('1.000,00')
    expect(fmtPrecio(1000, 'usd', 1000)).toContain('USD')
    expect(fmtPrecio(1000, 'usd', 1000)).toContain('1,00')
  })

  it('cotización 0/negativa cae a 1 y nulos dan —', () => {
    expect(fmtPrecio(50, 'usd', 0)).toContain('50,00')
    expect(fmtPrecio(null, 'pesos', 1000)).toBe('—')
  })
})

describe('fmtPrecioInsumo (valor guardado en USD)', () => {
  it('en pesos multiplica por venta; en USD queda igual', () => {
    expect(fmtPrecioInsumo(2, 'pesos', 1000)).toContain('2.000,00')
    expect(fmtPrecioInsumo(2, 'usd', 1000)).toContain('2,00')
    expect(fmtPrecioInsumo(undefined, 'pesos', 1000)).toBe('—')
  })
})
