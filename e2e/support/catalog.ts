import { expect, type Page } from '@playwright/test'
import { getRunPrefix } from './env'
import { cleanupByPrefix } from './api'

/** Replica normalizeNombre del backend (primera mayúscula, resto minúscula). */
export function nombreNormalizado(nombre: string): string {
  const t = nombre.trim()
  if (!t) return t
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()
}

/** Replica capitalizarNombre del backend (empresas): cada palabra capitalizada, salvo "y". */
export function nombreEmpresaNormalizado(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => {
      const lower = p.toLowerCase()
      return lower === 'y' ? lower : lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

/** Nombre único de la corrida para sembrar/limpiar por prefijo. */
export function nombreE2E(base: string): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `${getRunPrefix()} ${base} ${rand}`
}

export async function cleanupE2E(): Promise<void> {
  await cleanupByPrefix()
}

/** Abre un SelectAutocomplete por el texto de su trigger y elige la opción. */
export async function selectOption(page: Page, triggerText: string, optionText: string): Promise<void> {
  await page.getByRole('button', { name: triggerText }).first().click()
  await page.getByPlaceholder('Buscar...').fill(optionText)
  await page.getByRole('button', { name: optionText, exact: true }).last().click()
}

export interface CatalogoFlowOpts {
  /** Ruta del catálogo, ej: '/cultivos'. */
  path: string
  searchPlaceholder: string
  newButton: string
  nameInputId: string
  createButton: string
  /** Paso extra dentro del modal (ej: elegir categoría en Insumos). */
  extra?: (page: Page) => Promise<void>
}

/**
 * Flujo genérico de catálogo: crear → editar (renombrar) → desactivar.
 * La limpieza por prefijo garantiza quitar lo sembrado aunque falle un paso.
 */
export async function crearEditarDesactivar(page: Page, opts: CatalogoFlowOpts): Promise<void> {
  const nombre = nombreE2E('Item')
  const nombreEsperado = nombreNormalizado(nombre)
  const nombreEditado = `${nombre} Editado`
  const nombreEditadoEsperado = nombreNormalizado(nombreEditado)

  await page.goto(opts.path)
  await page.getByPlaceholder(opts.searchPlaceholder).fill(nombreEsperado)
  await page.getByRole('button', { name: opts.newButton }).first().click()
  await page.locator(`#${opts.nameInputId}`).fill(nombre)
  if (opts.extra) await opts.extra(page)
  await page.getByRole('button', { name: opts.createButton }).click()

  const fila = page.locator('tr', { hasText: nombreEsperado })
  await expect(fila.first()).toBeVisible()

  await fila.first().getByRole('button', { name: 'Editar' }).click()
  await page.locator(`#${opts.nameInputId}`).fill(nombreEditado)
  await page.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.locator('tr', { hasText: nombreEditadoEsperado }).first()).toBeVisible()

  const filaEditada = page.locator('tr', { hasText: nombreEditadoEsperado })
  await filaEditada.first().getByRole('button', { name: 'Desactivar' }).click()
  await expect(filaEditada.first()).toContainText(/Inactiv/i)
}
