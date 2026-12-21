import { test } from '@playwright/test'
import { cleanupE2E, crearEditarDesactivar } from '../support/catalog'

test.describe.serial('Catálogo Seguros', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar una aseguradora', async ({ page }) => {
    await crearEditarDesactivar(page, {
      path: '/seguros',
      searchPlaceholder: 'Buscar aseguradoras por nombre...',
      newButton: 'Nueva Aseguradora',
      nameInputId: 'aseg-nombre',
      createButton: 'Crear Aseguradora',
    })
  })
})
