import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'

// Sin rol admin a propósito: en CI sólo van credenciales de cuentas de
// prueba sin privilegios. El comportamiento de sys-admin se testea aparte
// (mocks/manual), nunca con una cuenta real en los secrets.
export type RoleKey = 'asesor' | 'productor'

export const ROLE_ENV: Record<RoleKey, { emailVar: string; passwordVar: string }> = {
  asesor: { emailVar: 'E2E_ASESOR_EMAIL', passwordVar: 'E2E_ASESOR_PASSWORD' },
  productor: { emailVar: 'E2E_PRODUCTOR_EMAIL', passwordVar: 'E2E_PRODUCTOR_PASSWORD' },
}

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const PREFIX_FILE = path.join(HERE, '../.auth/run-prefix.txt')

/**
 * Carga simple de env local (sin dependencias), en orden de prioridad:
 * e2e/.env.local, .env.local de la raíz y .env de la raíz (el que usa Vite
 * en dev; también está gitignoreado acá). No pisa lo ya presente en el
 * entorno (en CI mandan los secrets/vars de GitHub).
 */
export function loadLocalEnv(): void {
  for (const file of [
    path.join(HERE, '../.env.local'),
    path.join(ROOT, '.env.local'),
    path.join(ROOT, '.env'),
  ]) {
    if (!fs.existsSync(file)) continue
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
      if (!m) continue
      const key = m[1]
      let value = m[2]
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1)
      }
      if (process.env[key] === undefined) process.env[key] = value
    }
  }
}

export function requireAccounts(
  roles: RoleKey[] = Object.keys(ROLE_ENV) as RoleKey[],
): Record<RoleKey, { email: string; password: string }> {
  loadLocalEnv()
  const missing: string[] = []
  const out = {} as Record<RoleKey, { email: string; password: string }>
  for (const role of roles) {
    const { emailVar, passwordVar } = ROLE_ENV[role]
    const email = process.env[emailVar]
    const password = process.env[passwordVar]
    if (!email) missing.push(emailVar)
    if (!password) missing.push(passwordVar)
    out[role] = { email: email ?? '', password: password ?? '' }
  }
  if (missing.length > 0) {
    throw new Error(
      `Faltan variables E2E: ${missing.join(', ')}. ` +
        'Definilas en GitHub Secrets (CI) o en e2e/.env.local / .env.local (local). ' +
        'Ver e2e/README.md.',
    )
  }
  return out
}

export function storageStatePath(role: RoleKey): string {
  return path.join(HERE, '../.auth', `${role}.json`)
}

/**
 * Prefijo único de la corrida (para sembrar/limpiar). Lo genera el config
 * de Playwright al arrancar y queda en disco para que setup, specs y
 * teardown compartan el mismo valor.
 */
export function initRunPrefix(): string {
  loadLocalEnv()
  const fromEnv = process.env.E2E_RUN_PREFIX?.trim()
  const prefix = fromEnv || `E2E-${Date.now().toString(36)}`
  fs.mkdirSync(path.dirname(PREFIX_FILE), { recursive: true })
  fs.writeFileSync(PREFIX_FILE, prefix, 'utf8')
  process.env.E2E_RUN_PREFIX = prefix
  return prefix
}

export function getRunPrefix(): string {
  if (process.env.E2E_RUN_PREFIX?.trim()) return process.env.E2E_RUN_PREFIX.trim()
  try {
    const fromFile = fs.readFileSync(PREFIX_FILE, 'utf8').trim()
    if (fromFile) return fromFile
  } catch {
    // sin archivo: prefijo genérico de la corrida
  }
  return 'E2E'
}

export function getApiBaseUrl(): string {
  loadLocalEnv()
  const url =
    process.env.E2E_API_URL || process.env.VITE_API_URL || 'http://localhost:3063/api'
  return url.replace(/\/$/, '')
}

export function getFirebaseApiKey(): string {
  loadLocalEnv()
  const key = process.env.VITE_FIREBASE_API_KEY
  if (!key) {
    throw new Error(
      'Falta VITE_FIREBASE_API_KEY (en .env.local local o en Secrets/Vars de GitHub en CI).',
    )
  }
  return key
}
