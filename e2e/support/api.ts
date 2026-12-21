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
 * Limpieza por prefijo de corrida: desactiva (activo=false) todo ítem de
 * catálogo creado por los tests. Como sys-admin puede tocar cualquier
 * alcance (global/asesor/empresa), cubre lo sembrado por todos los roles.
 */
export async function cleanupByPrefix(prefix = getRunPrefix()): Promise<void> {
  const api = await apiForRole('admin')
  const grupos: { path: string; listPath: string; variedades?: boolean }[] = [
    { path: '/cultivos', listPath: '/cultivos?all=true', variedades: true },
    { path: '/labores', listPath: '/labores?all=true' },
    { path: '/costos', listPath: '/costos?all=true' },
    { path: '/insumos', listPath: '/insumos?all=true' },
    { path: '/aseguradoras', listPath: '/aseguradoras' },
    { path: '/categorias', listPath: '/categorias' },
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

/** Categoría de insumos para sembrar (global, sólo sys-admin). */
export async function ensureCategoriaE2E(): Promise<string> {
  const prefix = getRunPrefix()
  const nombre = process.env.E2E_CATEGORIA_NOMBRE || `${prefix} Categoria`
  const api = await apiForRole('admin')
  const categorias = await api.get<CatalogItem[]>('/categorias')
  const existente = categorias.find(
    (c) => c.nombre?.toLowerCase() === nombre.trim().toLowerCase(),
  )
  if (existente) return existente.nombre ?? nombre
  const creada = await api.post<CatalogItem>('/categorias', {
    nombre: nombre.trim(),
    descripcion: 'Categoría E2E (sembrada por global setup)',
  })
  const final = creada.nombre ?? nombre
  process.env.E2E_CATEGORIA_NOMBRE = final
  return final
}

export function categoriaE2E(): string {
  const prefix = getRunPrefix()
  const nombre = process.env.E2E_CATEGORIA_NOMBRE || `${prefix} Categoria`
  return nombre
}
