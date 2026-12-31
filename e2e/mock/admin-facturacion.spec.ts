import { expect, test } from '@playwright/test'
import { ADMIN_PROFILE, installMockBackend, loginMock } from './support/mock-backend'

// Vista de Facturación (plan mensual) como sys-admin, todo simulado:
// pendientes visibles arriba por dueño; pagadas abajo y colapsadas por defecto.

const BALANCE_MOCK = {
  desde: '1900-01-01',
  hasta: '9999-12-31',
  tarifaBase: 30000,
  plan: {
    precioReferencia: 30000,
    segmentos: [
      { hasta: 3, precio: 30000 },
      { hasta: 6, precio: 35000 },
      { hasta: null, precio: 50000 },
    ],
  },
  periodosDisponibles: ['2026/27', '2025/26'],
  resumen: { aCobrar: 50000, cobrado: 60000, total: 110000, pendientes: 1, pagados: 1 },
  empresas: [
    {
      idEmpresa: 25,
      nombre: 'Productor Qa',
      aCobrar: 50000,
      cobrado: 60000,
      duenos: [
        {
          idUsuario: 'prod-1',
          nombre: 'Productor Uno',
          email: 'prod@mock.local',
          aCobrar: 50000,
          cobrado: 60000,
          producciones: [
            {
              idCampania: 1,
              periodo: '2026/27',
              lote: 'Lote Pendiente',
              cultivo: 'Soja',
              creadoEn: '2026-08-10T12:00:00.000Z',
              fechaSiembra: '2026-08-05',
              estado: 'pendiente',
              monto: 50000,
              precioReferencia: 30000,
              usoTarifaBase: false,
              meses: 5,
              fechaPago: null,
            },
            {
              idCampania: 2,
              periodo: '2025/26',
              lote: 'Lote Pagado',
              cultivo: 'Maíz',
              creadoEn: '2025-08-10T12:00:00.000Z',
              fechaSiembra: '2025-08-05',
              estado: 'pagado',
              monto: 60000,
              precioReferencia: 30000,
              usoTarifaBase: false,
              meses: 6,
              fechaPago: '2026-02-15T12:00:00.000Z',
            },
          ],
        },
      ],
    },
  ],
}

test.describe('Admin (mock) — Facturación', () => {
  test.beforeEach(async ({ page }) => {
    await installMockBackend(page, ADMIN_PROFILE, { balance: BALANCE_MOCK })
    await loginMock(page, ADMIN_PROFILE)
  })

  test('pendientes visibles y pagadas colapsadas hasta expandirlas', async ({ page }) => {
    await page.goto('/facturacion')
    await expect(page.getByRole('heading', { name: 'Facturación' })).toBeVisible()

    // Filtro de campaña con todas por defecto; fechas vacías = sin filtro.
    await expect(page.getByRole('option', { name: '2026/27' })).toHaveCount(1)

    // La pendiente se ve con sus meses; la pagada no (bloque colapsado).
    await expect(page.getByText(/Lote Pendiente/)).toBeVisible()
    await expect(page.getByText(/5 meses/)).toBeVisible()
    await expect(page.getByText(/Lote Pagado/)).toHaveCount(0)

    await page.getByRole('button', { name: /Pagadas \(1\)/ }).click()
    await expect(page.getByText(/Lote Pagado/)).toBeVisible()
    await expect(page.getByText(/6 meses/)).toBeVisible()
  })

  test('el editor de segmentos está visible con los tramos del plan', async ({ page }) => {
    await page.goto('/facturacion')
    await expect(page.getByText(/Plan mensual/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Agregar segmento' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Guardar plan' })).toBeVisible()
  })

  test('guardar el plan refresca los totales sin recargar la página', async ({ page }) => {
    await page.goto('/facturacion')
    await expect(page.getByText('$50.000,00').first()).toBeVisible()
    // Cambiar el precio del primer segmento y guardar.
    await page.getByLabel('Cuota mensual en pesos').first().fill('31000')
    await page.getByRole('button', { name: 'Guardar plan' }).click()
    await expect(page.getByText('Plan actualizado')).toBeVisible()
    // Sin reload: el resumen debe reflejar el nuevo balance mockeado.
    await expect(page.getByText('$424.242,00')).toBeVisible({ timeout: 10_000 })
  })
})
