import { cleanupByPrefix } from './support/api'
import { getRunPrefix } from './support/env'

/**
 * Limpieza final: corre aunque fallen tests (salvo corte abrupto del
 * proceso). Desactiva todo lo sembrado con el prefijo de la corrida.
 */
export default async function globalTeardown(): Promise<void> {
  // Corrida sólo mock: no hay nada real que limpiar.
  const requested: string[] = []
  for (let i = 0; i < process.argv.length; i++) {
    if (process.argv[i] === '--project' && process.argv[i + 1]) requested.push(process.argv[i + 1])
    else if (process.argv[i].startsWith('--project=')) requested.push(process.argv[i].slice('--project='.length))
  }
  // Sin proyecto asesor en la corrida no hay ítems creados por limpiar
  // (la limpieza usa el token del asesor; mock-* directamente no toca nada real).
  if (requested.length > 0 && !requested.includes('asesor')) {
    console.log('[e2e] sin proyecto asesor: sin limpieza real')
    return
  }
  try {
    await cleanupByPrefix(getRunPrefix())
    console.log('[e2e] limpieza final por prefijo completa')
  } catch (e) {
    console.warn('[e2e] limpieza final falló (ver logs):', e)
  }
}
