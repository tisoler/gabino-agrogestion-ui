import { describe, expect, it } from 'vitest'
import {
  CATEGORIA_COLORS,
  colorCategoria,
  colorPrescripcion,
  getRoleLabel,
  PRESCRIPCION_ROW_COLORS,
  Roles,
  tieneRolAsesor,
} from './index'

describe('getRoleLabel', () => {
  it('devuelve la primera etiqueta conocida en orden de prioridad del arreglo', () => {
    expect(getRoleLabel([Roles.ASESOR])).toBe('Asesor')
    expect(getRoleLabel([Roles.PRODUCTOR, Roles.SYS_ADMIN])).toBe('Productor')
    expect(getRoleLabel([Roles.SYS_ADMIN, Roles.PRODUCTOR])).toBe('Admin')
    expect(getRoleLabel([])).toBe('')
    expect(getRoleLabel(undefined)).toBe('')
    expect(getRoleLabel(['desconocido'])).toBe('')
    expect(getRoleLabel([Roles.ASESOR_ADMIN])).toBe('Asesor Admin')
  })

  it('tieneRolAsesor incluye asesor-admin (asesor en todo excepto Variedades)', () => {
    expect(tieneRolAsesor([Roles.ASESOR])).toBe(true)
    expect(tieneRolAsesor([Roles.ASESOR_ADMIN])).toBe(true)
    expect(tieneRolAsesor([Roles.PRODUCTOR])).toBe(false)
    expect(tieneRolAsesor([Roles.SYS_ADMIN])).toBe(false)
    expect(tieneRolAsesor([])).toBe(false)
    expect(tieneRolAsesor(undefined)).toBe(false)
  })
})

describe('colorCategoria', () => {
  const cats = [
    { id: 2, nombre: 'Zeta' },
    { id: 1, nombre: 'Alfa' },
    { id: 3, nombre: 'Media' },
  ]

  it('asigna por posición alfabética y rota la paleta', () => {
    expect(colorCategoria(1, cats)).toBe(CATEGORIA_COLORS[0])
    expect(colorCategoria(3, cats)).toBe(CATEGORIA_COLORS[1])
    expect(colorCategoria(2, cats)).toBe(CATEGORIA_COLORS[2])
  })

  it('id nulo o inexistente usa el neutro', () => {
    expect(colorCategoria(null, cats)).toBe('bg-accent text-foreground border-border')
    expect(colorCategoria(999, cats)).toBe('bg-accent text-foreground border-border')
  })
})

describe('colorPrescripcion', () => {
  it('sin prescripción devuelve vacío; con id ordena únicos asc y rota', () => {
    expect(colorPrescripcion(null, [1, 2])).toBe('')
    expect(colorPrescripcion(5, [10, 5, 5, null])).toBe(PRESCRIPCION_ROW_COLORS[0])
    expect(colorPrescripcion(10, [10, 5])).toBe(PRESCRIPCION_ROW_COLORS[1])
    expect(colorPrescripcion(77, [10, 5])).toBe('')
  })
})
