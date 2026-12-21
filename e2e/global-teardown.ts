import { cleanupByPrefix } from './support/api'
import { getRunPrefix } from './support/env'

/**
 * Limpieza final: corre aunque fallen tests (salvo corte abrupto del
 * proceso). Desactiva todo lo sembrado con el prefijo de la corrida.
 */
export default async function globalTeardown(): Promise<void> {
  try {
    await cleanupByPrefix(getRunPrefix())
    console.log('[e2e] limpieza final por prefijo completa')
  } catch (e) {
    console.warn('[e2e] limpieza final falló (ver logs):', e)
  }
}
