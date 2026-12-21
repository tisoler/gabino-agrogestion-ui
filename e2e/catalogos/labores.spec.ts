import { test } from '@playwright/test'
import { cleanupE2E, crearEditarDesactivar } from '../support/catalog'

test.describe.serial('Catálogo Labores', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar una labor', async ({ page }) => {
    await crearEditarDesactivar(page, {
      path: '/labores',
      searchPlaceholder: 'Buscar labores por nombre o descripción...',
      newButton: 'Nueva Labor',
      nameInputId: 'labor-nombre',
      createButton: 'Crear Labor',
    })
  })
})
