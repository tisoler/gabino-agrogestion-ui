import { expect, test } from '../support/session'
import { cleanupE2E, nombreE2E, nombreEmpresaNormalizado } from '../support/catalog'

test.describe.serial('Productores', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear y renombrar un productor', async ({ sessionPage: page }) => {
    const raw = nombreE2E('Item')
    const esperado = nombreEmpresaNormalizado(raw)
    const rawEditado = `${raw} Editado`
    const esperadoEditado = nombreEmpresaNormalizado(rawEditado)
    const buscar = page.getByPlaceholder('Buscar por productor, asesor o usuario...')

    await page.goto('/productores')
    await buscar.fill(esperado)

    await page.getByRole('button', { name: 'Nuevo Productor' }).click()
    await page.locator('#empresa-nombre').fill(raw)
    await page.getByRole('button', { name: 'Crear productor' }).click()

    await expect(page.locator('#empresa-nombre')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: esperado })).toBeVisible()

    await page.getByRole('button', { name: `Editar nombre de ${esperado}` }).click()
    await page.locator('#empresa-nombre-edit').fill(rawEditado)
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.locator('#empresa-nombre-edit')).toHaveCount(0)

    await buscar.fill(esperadoEditado)
    await expect(page.getByRole('heading', { name: esperadoEditado })).toBeVisible()
  })
})
