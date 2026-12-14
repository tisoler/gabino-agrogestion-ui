import { useMemo, useState, type ReactNode } from 'react'
import {
  PrescripcionesFiltrosContext,
  type PrescripcionesFiltros,
} from './prescripciones-filtros-context'

const filtrosVacios: PrescripcionesFiltros = {
  empresaIds: [],
  campanias: [],
  campoIds: [],
  loteIds: [],
  laborIds: [],
  insumoIds: [],
}

/**
 * Conserva los filtros del listado de prescripciones mientras se navega entre
 * vistas (detalle, nueva, etc.). Vive en el Layout, que no se desmonta al
 * cambiar de ruta dentro de la zona protegida. Se reinicia al salir/entrar
 * (el Layout se desmonta al ir a /login).
 */
export function PrescripcionesFiltrosProvider({ children }: { children: ReactNode }) {
  const [filtros, setFiltrosState] = useState<PrescripcionesFiltros>(filtrosVacios)

  const value = useMemo(
    () => ({
      filtros,
      setFiltros: (patch: Partial<PrescripcionesFiltros>) =>
        setFiltrosState((prev) => ({ ...prev, ...patch })),
      resetFiltros: () => setFiltrosState(filtrosVacios),
    }),
    [filtros],
  )

  return (
    <PrescripcionesFiltrosContext.Provider value={value}>
      {children}
    </PrescripcionesFiltrosContext.Provider>
  )
}
