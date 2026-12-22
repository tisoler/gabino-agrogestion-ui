import { getApiBaseUrl, getFirebaseApiKey, getRunPrefix, requireAccounts, type RoleKey } from './env'

interface TokenResponse {
  idToken?: string
  error?: { message?: string }
}

interface CatalogItem {
  id: number
  nombre?: string
  activo?: boolean
  variedades?: CatalogItem[]
}

async function signIn(email: string, password: string): Promise<string> {
  const key = getFirebaseApiKey()
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  )
  const data = (await res.json().catch(() => ({}))) as TokenResponse
  if (!res.ok || !data.idToken) {
    throw new Error(
      `Login Firebase falló para ${email}: ${data.error?.message ?? res.status}`,
    )
  }
  return data.idToken
}

export class TestApi {
  constructor(private readonly token: string) {}

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    const data = text ? (JSON.parse(text) as T) : (undefined as T)
    if (!res.ok) {
      throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`)
    }
    return data
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path)
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body)
  }

  post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, body)
  }
}

export async function apiForRole(role: RoleKey): Promise<TestApi> {
  const accounts = requireAccounts()
  const { email, password } = accounts[role]
  return new TestApi(await signIn(email, password))
}

const empiezaConPrefijo = (nombre: string | undefined, prefix: string): boolean =>
  !!nombre && nombre.toLowerCase().startsWith(prefix.toLowerCase())

async function desactivarSiEsE2E(
  api: TestApi,
  path: string,
  items: CatalogItem[],
  prefix: string,
): Promise<number> {
  let n = 0
  for (const item of items) {
    if (item.activo === false) continue
    if (!empiezaConPrefijo(item.nombre, prefix)) continue
    try {
      await api.patch(`${path}/${item.id}`, { activo: false })
      n++
    } catch (e) {
      console.warn(`[e2e cleanup] PATCH ${path}/${item.id} falló:`, e)
    }
  }
  return n
}

/**
 * Limpieza por prefijo de corrida. Corre con el token del asesor de prueba.
 *
 * 1) Intenta el borrado físico (`POST /e2e/limpiar`): el servidor sólo borra
 *    ítems con ese prefijo E2E que sean del asesor (o sys-admin).
 * 2) Si la API destino todavía no tiene el endpoint (404), cae al soft-delete
 *    histórico (activo=false), que alcanza para no dejar ítems visibles.
 */
export async function cleanupByPrefix(prefix = getRunPrefix()): Promise<void> {
  const api = await apiForRole('asesor')
  try {
    const res = await api.post<{ eliminados?: Record<string, number> }>('/e2e/limpiar', {
      prefijo: prefix,
    })
    console.log(`[e2e cleanup] borrado físico ${prefix}:`, JSON.stringify(res.eliminados ?? {}))
    return
  } catch (e) {
    console.warn('[e2e cleanup] sin endpoint de borrado físico, fallback soft-delete:', e)
  }
  const grupos: { path: string; listPath: string; variedades?: boolean }[] = [
    { path: '/cultivos', listPath: '/cultivos?all=true', variedades: true },
    { path: '/labores', listPath: '/labores?all=true' },
    { path: '/costos', listPath: '/costos?all=true' },
    { path: '/insumos', listPath: '/insumos?all=true' },
    { path: '/aseguradoras', listPath: '/aseguradoras' },
  ]
  for (const g of grupos) {
    try {
      const items = await api.get<CatalogItem[]>(g.listPath)
      await desactivarSiEsE2E(api, g.path, items, prefix)
      if (g.variedades) {
        for (const cultivo of items) {
          if (cultivo.variedades) {
            await desactivarSiEsE2E(api, '/cultivos/variedades', cultivo.variedades, prefix)
          }
        }
      }
    } catch (e) {
      console.warn(`[e2e cleanup] ${g.path} falló:`, e)
    }
  }
}

/**
 * Primera categoría de insumo activa existente (las crea sys-admin; sin
 * cuenta admin no se siembra ninguna). El spec de Insumos la usa tal cual:
 * no se modifica, sólo se referencia al crear el insumo de prueba.
 */
export async function primeraCategoriaActiva(): Promise<string> {
  const api = await apiForRole('asesor')
  const categorias = await api.get<CatalogItem[]>('/categorias')
  const primera = categorias.find((c) => c.activo !== false && c.nombre)
  if (!primera?.nombre) {
    throw new Error(
      'Sin categorías de insumo activas: crear al menos una (sys-admin) para correr el E2E de Insumos.',
    )
  }
  return primera.nombre
}
