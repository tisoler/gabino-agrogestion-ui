import { describe, expect, it } from 'vitest'
import { decimalADms } from './geo'

describe('decimalADms', () => {
  it('convierte coordenadas S/O al formato de la aseguradora', () => {
    expect(decimalADms(-33.531568)).toBe("33º 31' 53,64''")
    expect(decimalADms(-60.953492)).toBe("60º 57' 12,57''")
  })

  it('usa valor absoluto y padding en minutos/segundos', () => {
    expect(decimalADms(33.5)).toBe("33º 30' 00,00''")
    expect(decimalADms(-0.0001)).toBe("0º 00' 00,36''")
  })

  it('no-finito devuelve —', () => {
    expect(decimalADms(Number.NaN)).toBe('—')
    expect(decimalADms(Number.POSITIVE_INFINITY)).toBe('—')
  })
})
