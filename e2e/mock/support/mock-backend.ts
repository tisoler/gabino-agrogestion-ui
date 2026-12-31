import type { Page, Route } from '@playwright/test'

/**
 * Backend simulado para los tests de admin: intercepta TODA la red de la
 * página y responde en local, sin tocar Firebase ni la API reales.
 *  - identitytoolkit / securetoken → login y token falsos pero bien formados
 *    (JWT con claims válidas para el SDK).
 *  - /api/* → fixtures en memoria; registra cada request recibida.
 *  - El dev server local (127.0.0.1) pasa tal cual.
 *  - Cualquier otro host externo se aborta: nada sale a URLs reales.
 */

export interface MockProfile {
  id: string
  nombreUsuario: string
  email: string
  idEmpresas: number[]
  roles: string[]
  permisos: string[]
}

export interface CapturedRequest {
  method: string
  path: string
  body: unknown
}

export class MockBackend {
  readonly requests: CapturedRequest[] = []

  find(method: string, pathIncludes: string): CapturedRequest | undefined {
    return this.requests.find((r) => r.method === method && r.path.includes(pathIncludes))
  }
}

const projectId = (): string => process.env.VITE_FIREBASE_PROJECT_ID || 'gabino-agrogestion'

function base64Url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj))
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

function fakeIdToken(profile: MockProfile): string {
  const now = Math.floor(Date.now() / 1000)
  const header = base64Url({ alg: 'none', typ: 'JWT' })
  const payload = base64Url({
    iss: `https://securetoken.google.com/${projectId()}`,
    aud: projectId(),
    auth_time: now - 60,
    user_id: profile.id,
    sub: profile.id,
    iat: now - 60,
    exp: now + 3600,
    email: profile.email,
    email_verified: true,
    firebase: {
      identities: { email: [profile.email] },
      sign_in_provider: 'password',
    },
  })
  return `${header}.${payload}.${base64Url('mock-signature')}`
}

async function fulfillJson(route: Route, body: unknown, status = 200): Promise<void> {
  await route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  })
}

function firebaseMockBody(url: URL, profile: MockProfile): unknown {
  const token = fakeIdToken(profile)
  const path = url.pathname
  if (path.includes('signInWithPassword') || path.includes('signUp')) {
    return {
      kind: 'identitytoolkit#VerifyPasswordResponse',
      localId: profile.id,
      email: profile.email,
      displayName: profile.nombreUsuario,
      emailVerified: true,
      idToken: token,
      registered: true,
      refreshToken: 'mock-refresh-token',
      expiresIn: '3600',
    }
  }
  if (path.includes('lookup')) {
    return {
      kind: 'identitytoolkit#GetAccountInfoResponse',
      users: [
        {
          localId: profile.id,
          email: profile.email,
          displayName: profile.nombreUsuario,
          emailVerified: true,
          createdAt: '1700000000000',
          lastLoginAt: '1700000000000',
          providers: [{ providerId: 'password', uid: profile.email, email: profile.email }],
        },
      ],
    }
  }
  if (url.hostname.includes('securetoken') || path.includes('/token')) {
    return {
      access_token: token,
      expires_in: '3600',
      token_type: 'Bearer',
      refresh_token: 'mock-refresh-token',
      id_token: token,
      user_id: profile.id,
      project_id: projectId(),
    }
  }
  return {}
}

interface MockFixtures {
  empresas?: { id: number; nombre: string }[]
  cultivos?: unknown[]
  categorias?: unknown[]
  insumos?: unknown[]
  candidatos?: unknown[]
  balance?: unknown
}

const EMPRESAS_DEFAULT = [
  { id: 1, nombre: 'Empresa Test' },
  { id: 2, nombre: 'Otra Empresa' },
]

export async function installMockBackend(
  page: Page,
  profile: MockProfile,
  fixtures: MockFixtures = {},
): Promise<MockBackend> {
  const backend = new MockBackend()
  const empresas = fixtures.empresas ?? EMPRESAS_DEFAULT
  // Estado mutable para el flujo guardar-plan → rebalance (sólo para ese test).
  const balanceState: any = fixtures.balance ? structuredClone(fixtures.balance) : undefined

  await page.route('**/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const isFirebase =
      url.hostname.includes('identitytoolkit') ||
      url.hostname.includes('securetoken') ||
      url.pathname.includes('identitytoolkit')

    if (isFirebase) {
      await fulfillJson(route, firebaseMockBody(url, profile))
      return
    }

    const apiIdx = url.pathname.indexOf('/api/')
    if (apiIdx >= 0) {
      const path = url.pathname.slice(apiIdx + '/api/'.length)
      let body: unknown
      try {
        const raw = request.postData()
        body = raw ? JSON.parse(raw) : undefined
      } catch {
        body = undefined
      }
      backend.requests.push({ method, path, body })

      if (method === 'GET' && path === 'auth/me') {
        await fulfillJson(route, profile)
      } else if (method === 'GET' && path === 'empresas') {
        await fulfillJson(route, empresas)
      } else if (method === 'GET' && path.startsWith('cultivos/variedades')) {
        await fulfillJson(route, [])
      } else if (method === 'GET' && path.startsWith('cultivos')) {
        await fulfillJson(route, fixtures.cultivos ?? [])
      } else if (method === 'POST' && path === 'cultivos') {
        await fulfillJson(route, { id: 999, activo: true, variedades: [], ...(body as object) }, 201)
      } else if (method === 'GET' && path.startsWith('categorias')) {
        await fulfillJson(route, fixtures.categorias ?? [])
      } else if (method === 'GET' && path.startsWith('insumos')) {
        await fulfillJson(route, fixtures.insumos ?? [])
      } else if (method === 'PATCH' && path === 'facturacion/plan' && balanceState) {
        balanceState.plan = {
          precioReferencia: (body as { segmentos?: { precio: number }[] })?.segmentos?.[0]?.precio ?? balanceState.plan?.precioReferencia,
          segmentos: (body as { segmentos?: unknown })?.segmentos,
        }
        balanceState.resumen = { ...balanceState.resumen, aCobrar: 424242, total: 424242 + (balanceState.resumen?.cobrado ?? 0) }
        await fulfillJson(route, body ?? {})
      } else if (method === 'GET' && path.startsWith('facturacion/balance')) {
        await fulfillJson(route, balanceState ?? { resumen: {}, empresas: [], periodosDisponibles: [] })
      } else if (method === 'GET' && path.startsWith('usuarios/candidatos')) {
        await fulfillJson(route, fixtures.candidatos ?? [])
      } else if (method === 'POST' && path === 'cache/invalidate') {
        await fulfillJson(route, { ok: true })
      } else if (method === 'GET') {
        // Dashboard/notificaciones/etc.: vacío alcanza para estas vistas.
        await fulfillJson(route, [])
      } else {
        await fulfillJson(route, body ?? {})
      }
      return
    }

    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') {
      await route.continue()
      return
    }
    await route.abort()
  })

  return backend
}

/** Login por UI contra el Firebase simulado (credenciales cualesquiera). */
export async function loginMock(page: Page, profile: MockProfile): Promise<void> {
  await page.goto('/login')
  await page.locator('#email').fill(profile.email)
  await page.locator('#password').fill('mock-password')
  await page.getByRole('button', { name: /iniciar sesión/i }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 })
}

export const ADMIN_PROFILE: MockProfile = {
  id: 'mock-admin-uid',
  nombreUsuario: 'Admin Mock',
  email: 'admin@mock.local',
  idEmpresas: [],
  roles: ['sys-admin'],
  permisos: [
    'lectura:cultivo', 'escritura:cultivo',
    'lectura:insumo', 'escritura:insumo',
    'lectura:labor', 'escritura:labor',
    'lectura:costo', 'escritura:costo',
    'lectura:campania', 'lectura:prescripcion', 'lectura:reporte',
    'lectura:productor', 'lectura:lote', 'lectura:mensaje-masivo',
    'lectura:monitoreo-lote', 'lectura:analisis-clima',
  ],
}
