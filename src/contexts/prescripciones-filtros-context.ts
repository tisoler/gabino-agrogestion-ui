import { createContext, useContext } from 'react'

export interface PrescripcionesFiltros {
  empresaIds: number[]
  campanias: string[]
  campoIds: number[]
  loteIds: number[]
  laborIds: number[]
  insumoIds: number[]
}

export interface PrescripcionesFiltrosContextType {
  filtros: PrescripcionesFiltros
  setFiltros: (patch: Partial<PrescripcionesFiltros>) => void
  resetFiltros: () => void
}

export const PrescripcionesFiltrosContext = createContext<
  PrescripcionesFiltrosContextType | undefined
>(undefined)

export function usePrescripcionesFiltros() {
  const context = useContext(PrescripcionesFiltrosContext)
  if (context === undefined) {
    throw new Error('usePrescripcionesFiltros must be used within a PrescripcionesFiltrosProvider')
  }
  return context
}
