import { test } from '@playwright/test'
import { categoriaE2E } from '../support/api'
import { cleanupE2E, crearEditarDesactivar, selectOption } from '../support/catalog'

test.describe.serial('Catálogo Insumos', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar un insumo (con categoría E2E)', async ({ page }) => {
    await crearEditarDesactivar(page, {
      path: '/insumos',
      searchPlaceholder: 'Buscar por nombre o descripción...',
      newButton: 'Nuevo Insumo',
      nameInputId: 'insumo-nombre',
      createButton: 'Crear Insumo',
      extra: async (p) => {
        await selectOption(p, 'Seleccionar categoría...', categoriaE2E())
      },
    })
  })
})
