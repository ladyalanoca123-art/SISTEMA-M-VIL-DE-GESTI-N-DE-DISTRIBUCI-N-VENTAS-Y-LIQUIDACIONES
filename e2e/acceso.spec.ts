import { expect, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('sin sesión, la app lleva a Ingresar y no muestra pestañas', async ({ page }) => {
  await page.goto('/tiendas')
  await expect(page).toHaveURL(/\/ingresar$/)
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Barra inferior' })).toHaveCount(0)
})

test('una contraseña incorrecta muestra un mensaje y no entra', async ({ page }) => {
  await ingresar(page, { ...ADMIN, contrasena: 'equivocada' })
  await expect(page.getByRole('alert')).toHaveText('Correo o contraseña incorrectos.')
  await expect(page).toHaveURL(/\/ingresar$/)
})

test('el administrador ingresa, navega por las 5 pestañas y cierra sesión', async ({ page }) => {
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()

  const barra = page.getByRole('navigation', { name: 'Barra inferior' })
  await expect(barra).toBeVisible()
  for (const [pestana, ruta] of [
    ['Ventas', '/ventas'],
    ['Tiendas', '/tiendas'],
    ['Reportes', '/reportes'],
    ['Configuración', '/configuracion'],
    ['Inicio', '/'],
  ] as const) {
    await barra.getByRole('link', { name: pestana }).click()
    await expect(page).toHaveURL(new RegExp(`${ruta}$`))
  }

  await barra.getByRole('link', { name: 'Configuración' }).click()
  await expect(page.getByRole('link', { name: 'Usuarios y permisos' })).toBeVisible()

  const antes = await page.evaluate(() => Object.keys(localStorage))
  expect(antes.some((k) => k.startsWith('sb-'))).toBe(true)

  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/ingresar$/)
  const despues = await page.evaluate(() => Object.keys(localStorage))
  expect(despues.filter((k) => k.startsWith('sb-') || k.startsWith('sdv.'))).toEqual([])

  // Después de cerrar sesión no se puede volver atrás a la app.
  await page.goto('/configuracion')
  await expect(page).toHaveURL(/\/ingresar$/)
})

test('el operador no accede a las pantallas de administrador', async ({ page }) => {
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()

  await page.getByRole('navigation', { name: 'Barra inferior' }).getByRole('link', { name: 'Configuración' }).click()
  await expect(page.getByRole('link', { name: 'Productos y precios' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Usuarios y permisos' })).toHaveCount(0)

  await page.goto('/configuracion/usuarios')
  await expect(page.getByRole('heading', { name: 'Sin permiso' })).toBeVisible()
})

test('un usuario desactivado no puede entrar', async ({ page }) => {
  await page.unrouteAll()
  await simularSupabase(page, [{ ...OPERADOR, activo: false }])
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('status')).toContainText('no está activo')
  await expect(page).toHaveURL(/\/ingresar$/)
  const claves = await page.evaluate(() => Object.keys(localStorage))
  expect(claves.filter((k) => k.startsWith('sb-'))).toEqual([])
})

test('sin conexión se avisa que no se pueden confirmar operaciones', async ({ page, context }) => {
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await context.setOffline(true)
  await expect(page.getByText(/No se pueden confirmar operaciones/)).toBeVisible()
})

test('la app tiene manifiesto e íconos para instalarse', async ({ page, request }) => {
  await page.goto('/ingresar')
  const enlace = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(enlace).toBeTruthy()
  const manifiesto = await (await request.get(`/${enlace!.replace(/^\//, '')}`)).json()
  expect(manifiesto.display).toBe('standalone')
  expect(manifiesto.start_url).toBe('/')
  const tamanos = manifiesto.icons.map((i: { sizes: string }) => i.sizes)
  expect(tamanos).toEqual(expect.arrayContaining(['192x192', '512x512']))
  expect(manifiesto.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
  expect((await request.get('/sw.js')).ok()).toBe(true)
})
