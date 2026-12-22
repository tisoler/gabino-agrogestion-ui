import { test } from '../support/session'
import { cleanupE2E, crearEditarDesactivar } from '../support/catalog'

test.describe.serial('Catálogo Costos', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar un costo', async ({ sessionPage: page }) => {
    await crearEditarDesactivar(page, {
      path: '/costos',
      searchPlaceholder: 'Buscar costos por nombre o descripción...',
      newButton: 'Nuevo Costo',
      nameInputId: 'costo-nombre',
      createButton: 'Crear Costo',
    })
  })
})
