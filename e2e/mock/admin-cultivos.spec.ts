import { expect, test } from '@playwright/test'
import { ADMIN_PROFILE, installMockBackend, loginMock, type MockBackend } from './support/mock-backend'

// Tests de la vista de sys-admin SIN backend ni cuentas reales: toda la red
// (Firebase Auth + API) está simulada por installMockBackend. Reemplazan al
// proyecto admin real, que no corre en CI para no exponer credenciales.

const CULTIVOS_MOCK = [
  {
    id: 10,
    nombre: 'Soja',
    descripcion: '',
    tipoCosecha: 'gruesa',
    idEmpresa: null,
    uidPropietario: null,
    activo: true,
    variedades: [
      { id: 100, idCultivo: 10, nombre: 'Yams', idEmpresa: null, uidPropietario: null, activo: true },
      { id: 101, idCultivo: 10, nombre: 'Dm 40', idEmpresa: null, uidPropietario: 'asesor-1', activo: true },
    ],
  },
]

test.describe('Admin (mock) — Cultivos', () => {
  let backend: MockBackend

  test.beforeEach(async ({ page }) => {
    backend = await installMockBackend(page, ADMIN_PROFILE, { cultivos: CULTIVOS_MOCK })
    await loginMock(page, ADMIN_PROFILE)
  })

  test('ve el badge Admin y el tag Global en las variedades globales', async ({ page }) => {
    await page.goto('/cultivos')
    await expect(page.getByPlaceholder('Buscar por cultivo o variedad...')).toBeVisible()
    await expect(page.getByText('Admin', { exact: true }).first()).toBeVisible()

    // Click en la row (sin tocar botones) expande las variedades.
    // Se acota a la tabla: las cards mobile también están en el DOM (ocultas).
    await page.locator('tr', { hasText: 'Soja' }).first().click()
    const tabla = page.locator('table')
    await expect(tabla.getByText('Yams')).toBeVisible()
    await expect(tabla.getByText('Dm 40')).toBeVisible()
    // La variedad global lleva el tag Global; la del asesor, su alcance.
    const filaYams = tabla.locator('div', { hasText: 'Yams' }).last()
    await expect(filaYams).toContainText('Global')
  })

  test('crea un cultivo con alcance Global por defecto', async ({ page }) => {
    await page.goto('/cultivos')
    await page.getByRole('button', { name: 'Nuevo Cultivo' }).click()
    await page.locator('#cultivo-nombre').fill('Cultivo Mock')
    // Como sys-admin el alta arranca en Global (todos).
    await expect(page.getByText('Global (todos)')).toBeVisible()
    await page.getByRole('button', { name: 'Crear Cultivo' }).click()

    await expect(page.locator('#cultivo-nombre')).toHaveCount(0)
    const post = backend.find('POST', 'cultivos')
    expect(post).toBeTruthy()
    expect((post?.body as { alcance?: string })?.alcance).toBe('global')
  })
})
