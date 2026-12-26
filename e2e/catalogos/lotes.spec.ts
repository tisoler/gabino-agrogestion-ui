import { expect, test } from '../support/session'
import { apiForRole } from '../support/api'
import { cleanupE2E, nombreE2E, selectOption } from '../support/catalog'

interface UsuarioEmpresa {
  uid: string
  nombreUsuario?: string | null
  email?: string | null
  roles?: string[]
}

test.describe.serial('Lotes', () => {
  test.afterAll(async () => {
    await cleanupE2E()
  })

  test('crear (con campo nuevo), editar y desactivar un lote', async ({ sessionPage: page }) => {
    const api = await apiForRole('asesor')
    const empresas = await api.get<{ id: number; nombre: string }[]>('/empresas')
    const empresa =
      empresas.find((e) => e.nombre.toLowerCase().includes('productor qa')) ?? empresas[0]
    expect(empresa, 'el asesor de prueba debe tener una empresa asignada').toBeTruthy()
    const usuarios = await api.get<UsuarioEmpresa[]>(`/empresas/${empresa.id}/usuarios`)
    expect(usuarios.length, 'la empresa de prueba debe tener usuarios (dueño)').toBeGreaterThan(0)
    const dueno = usuarios[0]
    const labelDueno =
      (dueno.nombreUsuario || dueno.email || dueno.uid) +
      (dueno.roles?.includes('asesor') || dueno.roles?.includes('asesor-admin')
        ? ' (asesor)'
        : dueno.roles?.includes('productor')
          ? ' (productor)'
          : '')

    const campoRaw = nombreE2E('Campo')
    const raw = nombreE2E('Lote')
    const rawEditado = `${raw} Editado`
    const buscar = page.getByPlaceholder('Buscar por descripción, dueño o UID...')

    await page.goto('/lotes/nuevo')
    await expect(page.getByRole('heading', { name: 'Nuevo lote' })).toBeVisible()

    // Dueño: usuario de la empresa de prueba (el form ya trae esa empresa por defecto).
    await expect(page.getByText('Seleccionar usuario')).toBeVisible()
    await selectOption(page, 'Seleccionar usuario', labelDueno)

    // Campo nuevo desde el modal del formulario.
    await page.getByTitle('Crear nuevo campo').click()
    await page.locator('#campo-nombre').fill(campoRaw)
    await page.getByRole('button', { name: 'Crear', exact: true }).click()
    await expect(page.locator('#campo-nombre')).toHaveCount(0)

    await page.locator('#lote-descripcion').fill(raw)
    await page.getByRole('button', { name: 'Crear Lote' }).click()
    await page.waitForURL((url) => url.pathname === '/lotes')

    await buscar.fill(raw)
    const fila = page.locator('tr', { hasText: raw }).first()
    await expect(fila).toBeVisible()

    // Editar la descripción desde el detalle.
    await fila.getByRole('button', { name: 'Editar' }).click()
    await page.locator('#lote-descripcion').fill(rawEditado)
    await page.getByRole('button', { name: 'Guardar cambios' }).click()
    await expect(page.getByText('Cambios guardados.')).toBeVisible()

    await page.getByRole('button', { name: 'Volver' }).click()
    await buscar.fill(rawEditado)
    const filaEditada = page.locator('tr', { hasText: rawEditado }).first()
    await expect(filaEditada).toBeVisible()
    await filaEditada.getByRole('button', { name: 'Desactivar' }).click()
    await expect(filaEditada).toContainText(/Inactivo/i)
  })
})
