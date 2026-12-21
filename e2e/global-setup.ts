import * as fs from 'node:fs'
import * as path from 'node:path'
import { chromium, type FullConfig } from '@playwright/test'
import {
  getRunPrefix,
  requireAccounts,
  ROLE_ENV,
  storageStatePath,
  type RoleKey,
} from './support/env'
import { cleanupByPrefix, ensureCategoriaE2E } from './support/api'

/**
 * Setup global: limpia por prefijo de la corrida, siembra la categoría de
 * insumos E2E y guarda el storageState de cada rol (login real por UI).
 */
export default async function globalSetup(config: FullConfig): Promise<void> {
  const accounts = requireAccounts()
  const prefix = getRunPrefix()
  console.log(`[e2e] corrida ${prefix}`)

  await cleanupByPrefix(prefix)
  const categoria = await ensureCategoriaE2E()
  console.log(`[e2e] categoría E2E: ${categoria}`)
  process.env.E2E_CATEGORIA_NOMBRE = categoria

  const baseURL =
    (config.projects[0]?.use?.baseURL as string | undefined) ??
    process.env.E2E_BASE_URL ??
    'http://127.0.0.1:5173'

  const browser = await chromium.launch()
  try {
    for (const role of Object.keys(ROLE_ENV) as RoleKey[]) {
      const { email, password } = accounts[role]
      const context = await browser.newContext({ baseURL })
      const page = await context.newPage()
      await page.goto('/login')
      await page.locator('#email').fill(email)
      await page.locator('#password').fill(password)
      await page.getByRole('button', { name: /iniciar sesión/i }).click()
      await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 })
      const statePath = storageStatePath(role)
      fs.mkdirSync(path.dirname(statePath), { recursive: true })
      await context.storageState({ path: statePath })
      await context.close()
      console.log(`[e2e] sesión ${role} guardada`)
    }
  } finally {
    await browser.close()
  }
}
