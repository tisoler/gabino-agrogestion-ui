import { test } from '../support/session'
import { primeraCategoriaActiva } from '../support/api'
import { cleanupE2E, crearEditarDesactivar, selectOption } from '../support/catalog'

test.describe.serial('Catálogo Insumos', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear, editar y desactivar un insumo (con categoría existente)', async ({ sessionPage: page }) => {
    await crearEditarDesactivar(page, {
      path: '/insumos',
      searchPlaceholder: 'Buscar por nombre o descripción...',
      newButton: 'Nuevo Insumo',
      nameInputId: 'insumo-nombre',
      createButton: 'Crear Insumo',
      // Sin admin no se siembra categoría (crearlas es sys-admin): se usa
      // la primera activa existente, sin modificarla.
      extra: async (p) => {
        await selectOption(p, 'Seleccionar categoría...', await primeraCategoriaActiva())
      },
    })
  })
})
