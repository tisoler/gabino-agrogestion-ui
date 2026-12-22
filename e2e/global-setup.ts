import type { FullConfig } from '@playwright/test'
import { getRunPrefix, requireAccounts, ROLE_ENV, type RoleKey } from './support/env'
import { cleanupByPrefix } from './support/api'

/** Proyectos pedidos por CLI (`--project=x`), para saber si hacen falta cuentas reales. */
function requestedProjects(): string[] {
  const out: string[] = []
  const args = process.argv
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--project' && args[i + 1]) out.push(args[i + 1])
    else if (args[i].startsWith('--project=')) out.push(args[i].slice('--project='.length))
  }
  return out
}

/**
 * Setup global: valida las cuentas de los roles a correr y limpia por
 * prefijo de la corrida (con el token del asesor). El login por UI ahora
 * lo hace la fixture `sessionPage` de cada test (ver support/session.ts):
 * el storageState no captura la sesión de Firebase (IndexedDB).
 * Sin admin: sólo asesor y productor. Los proyectos mock-* no necesitan
 * nada de esto.
 */
export default async function globalSetup(_config: FullConfig): Promise<void> {
  const prefix = getRunPrefix()
  console.log(`[e2e] corrida ${prefix}`)

  const requested = requestedProjects()
  const rolesNeeded = (Object.keys(ROLE_ENV) as RoleKey[]).filter(
    (role) => requested.length === 0 || requested.includes(role),
  )
  if (rolesNeeded.length === 0) {
    console.warn('[e2e] corrida sólo mock: sin cuentas reales que preparar')
    return
  }
  requireAccounts(rolesNeeded)

  if (rolesNeeded.includes('asesor')) {
    await cleanupByPrefix(prefix)
  }
}
