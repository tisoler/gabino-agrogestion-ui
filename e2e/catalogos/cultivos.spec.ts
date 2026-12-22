import { test } from '../support/session'
import { cleanupE2E, crearEditarDesactivar } from '../support/catalog'

test.describe.serial('Catálogo Cultivos', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar un cultivo', async ({ sessionPage: page }) => {
    await crearEditarDesactivar(page, {
      path: '/cultivos',
      searchPlaceholder: 'Buscar por cultivo o variedad...',
      newButton: 'Nuevo Cultivo',
      nameInputId: 'cultivo-nombre',
      createButton: 'Crear Cultivo',
    })
  })
})
