import { describe, expect, it } from 'vitest'
import {
  convertirUnidadImpresionValor,
  fmtCantidad,
  fmtDosisCantidad,
  fmtFecha,
  fmtHa,
  fmtNroPrescripcion,
} from './prescripciones'

describe('formato de prescripciones', () => {
  it('fmtHa / fmtCantidad: es-AR y — ante nulos', () => {
    expect(fmtHa(12.5)).toContain('12,5 ha')
    expect(fmtHa(null)).toBe('—')
    expect(fmtCantidad(1234.56)).toContain('1.234,56')
    expect(fmtCantidad(undefined)).toBe('—')
  })

  it('fmtNroPrescripcion E-AA-N y — ante nulos', () => {
    expect(fmtNroPrescripcion(12, 26, 104)).toBe('12-26-104')
    expect(fmtNroPrescripcion(null, 26, 104)).toBe('—')
  })

  it('fmtFecha corta y tolera entradas raras', () => {
    expect(fmtFecha('2026-05-20')).toContain('20')
    expect(fmtFecha(null)).toBe('—')
    expect(fmtFecha('no-fecha')).toBe('no-fecha')
  })
})

describe('conversión de unidades para impresión', () => {
  it('valores < 1 en kg/lt pasan a gr/cc de forma independiente', () => {
    expect(convertirUnidadImpresionValor(0.5, 'kg')).toEqual({ valor: 500, unidad: 'gr' })
    expect(convertirUnidadImpresionValor(0.5, 'lt')).toEqual({ valor: 500, unidad: 'cc' })
    expect(convertirUnidadImpresionValor(150, 'lt')).toEqual({ valor: 150, unidad: 'lt' })
    expect(convertirUnidadImpresionValor(2, 'unidad')).toEqual({ valor: 2, unidad: 'u' })
    expect(convertirUnidadImpresionValor(null, null)).toEqual({ valor: null, unidad: null })
  })

  it('fmtDosisCantidad combina número, unidad convertida y /ha', () => {
    expect(fmtDosisCantidad(0.5, 'lt', 2, true)).toContain('cc/ha')
    expect(fmtDosisCantidad(2, 'kg')).toContain('kg')
    expect(fmtDosisCantidad(null, null)).toBe('—')
  })
})
