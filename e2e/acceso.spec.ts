import { expect, test } from '@playwright/test'

// Proyecto productor: los catálogos no son accesibles (canRead incluye !isProductor).
const RUTAS = ['/cultivos', '/labores', '/costos', '/insumos', '/seguros']

for (const ruta of RUTAS) {
  test(`productor no accede a ${ruta}`, async ({ page }) => {
    await page.goto(ruta)
    await expect(page.getByText('Acceso Denegado')).toBeVisible()
  })
}
