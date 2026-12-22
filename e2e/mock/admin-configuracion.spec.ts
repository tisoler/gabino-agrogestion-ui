import { expect, test } from '@playwright/test'
import { ADMIN_PROFILE, installMockBackend, loginMock, type MockBackend } from './support/mock-backend'

// Tests de vistas exclusivas de sys-admin, todo simulado (sin red real).

test.describe('Admin (mock) — Configuración e Insumos', () => {
  let backend: MockBackend

  test.beforeEach(async ({ page }) => {
    backend = await installMockBackend(page, ADMIN_PROFILE, {
      categorias: [{ id: 1, nombre: 'Fertilizantes', activo: true }],
      insumos: [],
    })
    await loginMock(page, ADMIN_PROFILE)
  })

  test('accede a Configuración desde el sidebar y limpia la caché', async ({ page }) => {
    await page.getByRole('link', { name: 'Configuración' }).click()
    await expect(page.getByRole('heading', { name: 'Configuración' })).toBeVisible()

    await page.getByRole('button', { name: 'Limpiar caché' }).click()
    await expect(page.getByText('Caché limpiada correctamente.')).toBeVisible()
    expect(backend.find('POST', 'cache/invalidate')).toBeTruthy()
  })

  test('en Insumos puede crear categorías nuevas (sólo sys-admin)', async ({ page }) => {
    await page.goto('/insumos')
    await page.getByRole('button', { name: 'Nuevo Insumo' }).click()
    await expect(page.getByTitle('Crear nueva categoría')).toBeVisible()
  })
})
