import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  calcularResultados,
  costoPonderadoHa,
  costoPonderadoInsumoRowHa,
  costoTotalCostoRowHa,
  costoTotalInsumoRowHa,
  fmtMoneda,
  fmtNroCampania,
  fmtNumero,
  formatInputNumber,
  periodosCampania,
  round2,
  type CampaniaCostoDetalle,
  type CampaniaInsumoDetalle,
  type CampaniaLaborDetalle,
} from './campanias'

const labor = (o: Partial<CampaniaLaborDetalle> = {}): CampaniaLaborDetalle => ({
  id: 1,
  idCampania: 1,
  idLabor: 1,
  fecha: '2026-05-01',
  superficieLaboreada: 50,
  costoLaborHa: 200,
  ...o,
})
const insumo = (o: Partial<CampaniaInsumoDetalle> = {}): CampaniaInsumoDetalle => ({
  id: 1,
  idCampania: 1,
  idInsumo: 1,
  unidadesHa: 2,
  costoUnidad: 10,
  superficieAplicada: 50,
  ...o,
})
const costo = (o: Partial<CampaniaCostoDetalle> = {}): CampaniaCostoDetalle => ({
  id: 1,
  idCampania: 1,
  idCosto: 1,
  unidadesHa: 3,
  costoUnidad: 10,
  ...o,
})

describe('ponderados por ha', () => {
  it('labor: (costo/ha x sup laboreada) / sup sembrada; 0 sin sup sembrada', () => {
    expect(costoPonderadoHa(labor(), 100)).toBeCloseTo(100)
    expect(costoPonderadoHa(labor(), 0)).toBe(0)
    expect(costoPonderadoHa(labor(), -5)).toBe(0)
  })

  it('insumo ponderado y total', () => {
    expect(costoPonderadoInsumoRowHa(insumo(), 100)).toBeCloseTo(10)
    expect(costoTotalInsumoRowHa(insumo())).toBeCloseTo(20)
    expect(costoPonderadoInsumoRowHa(insumo(), 0)).toBe(0)
  })

  it('costo vario total = unidades/ha x costo/unidad', () => {
    expect(costoTotalCostoRowHa(costo())).toBeCloseTo(30)
  })
})

describe('calcularResultados (espejo del backend)', () => {
  const base = {
    supSembrada: 100,
    supCosechada: 80,
    prodNetaTotalQq: 4000,
    precioXQq: 300,
    comercializacionPct: 10,
    cosechaXHa: 100,
    alquilerQqHa: 10,
    labores: [labor()],
    insumos: [insumo()],
    costos: [costo()],
  }

  it('márgenes con insumos USD convertidos y alquiler con fallback a venta', () => {
    const r = calcularResultados(base, 1000)
    expect(r.rendimientoQqHa).toBeCloseTo(50)
    expect(r.ingresoNetoHa).toBeCloseTo(13500)
    expect(r.costoTotalInsumosHa).toBeCloseTo(10000)
    expect(r.margenBrutoSAlquilerHa).toBeCloseTo(3270)
    expect(r.costoAlquilerHa).toBeCloseTo(3000)
    expect(r.margenBrutoCAlquilerHa).toBeCloseTo(270)
  })

  it('precio propio de alquiler manda sobre el de venta', () => {
    const r = calcularResultados({ ...base, alquilerPrecioXQq: 250 }, 1000)
    expect(r.costoAlquilerHa).toBeCloseTo(2500)
  })

  it('sin sup cosechada, rinde e ingreso en 0', () => {
    const r = calcularResultados({ ...base, supCosechada: null }, 1000)
    expect(r.rendimientoQqHa).toBe(0)
    expect(r.ingresoNetoHa).toBe(0)
  })
})

describe('formato y períodos', () => {
  afterEach(() => vi.useRealTimers())

  it('fmtNroCampania arma E-AA-N y — ante nulos', () => {
    expect(fmtNroCampania(5, 26, 7)).toBe('5-26-7')
    expect(fmtNroCampania(null, 26, 7)).toBe('—')
    expect(fmtNroCampania(5, undefined, 7)).toBe('—')
  })

  it('fmtNumero/fmtMoneda en es-AR y — ante nulos/NaN', () => {
    expect(fmtNumero(1234.5, 2)).toContain('1.234,50')
    expect(fmtNumero(null)).toBe('—')
    expect(fmtNumero(Number.NaN)).toBe('—')
    expect(fmtMoneda(100)).toContain('$')
  })

  it('round2 y formatInputNumber', () => {
    expect(round2(1.004)).toBeCloseTo(1)
    expect(round2(1.006)).toBeCloseTo(1.01)
    expect(round2(-1.006)).toBeCloseTo(-1.01)
    expect(formatInputNumber(0)).toBe('0')
    expect(formatInputNumber(12.5)).toBe('12.50')
    expect(formatInputNumber(undefined)).toBe('0')
  })

  it('periodosCampania: desde 25/26 hasta el año en curso, más reciente primero', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 2, 15))
    expect(periodosCampania()).toEqual(['26/27', '25/26'])
    vi.setSystemTime(new Date(2025, 0, 10))
    expect(periodosCampania()).toEqual(['25/26'])
  })
})
