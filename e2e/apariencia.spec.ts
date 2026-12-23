import { expect, type Page, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const tienda = (id: string, nombre: string, activo = true) => ({
  id,
  nombre,
  responsable: null,
  telefono: null,
  direccion: null,
  notas: null,
  activo,
  credito_autorizado: false,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad: 'firme',
})

async function simular(page: Page) {
  await simularSupabase(page)
  await page.route('**/rest/v1/configuracion**', (r) => r.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/tiendas**', (r) =>
    r.fulfill({ json: [tienda('t1', 'Tienda Norte'), tienda('t2', 'Tienda Sur'), tienda('t3', 'Tienda Vieja', false)] }),
  )
  await page.route('**/rest/v1/deudas_tiendas**', (r) => r.fulfill({ json: [{ tienda_id: 't1', deuda: 120, ventas_pendientes: 1 }] }))
}
const fila = (page: Page, nombre: string) => page.getByRole('list', { name: 'Lista de tiendas' }).getByRole('listitem').filter({ hasText: nombre })
const tema = (page: Page) => page.locator('html')

test('cada tienda dice si debe o está al día', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await page.getByRole('link', { name: 'Tiendas', exact: true }).click()
  await expect(fila(page, 'Tienda Norte')).toContainText('Debe Bs 120,00')
  await expect(fila(page, 'Tienda Sur')).toContainText('Al día')
  await page.getByLabel('Mostrar también las inactivas').check()
  await expect(fila(page, 'Tienda Vieja')).toContainText('Inactiva')
  await expect(fila(page, 'Tienda Vieja')).not.toContainText('Al día')
})

test('quien no puede ver deudas no ve las etiquetas', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await page.getByRole('link', { name: 'Tiendas', exact: true }).click()
  await expect(fila(page, 'Tienda Norte')).toBeVisible()
  await expect(page.getByText(/Al día|Debe Bs/)).toHaveCount(0)
})

test('si no se pudo leer la deuda, no se dice que está al día', async ({ page }) => {
  await simular(page)
  await page.route('**/rest/v1/deudas_tiendas**', (r) => r.fulfill({ status: 500, json: { message: 'x' } }))
  await ingresar(page, ADMIN)
  await page.getByRole('link', { name: 'Tiendas', exact: true }).click()
  await expect(fila(page, 'Tienda Sur')).toBeVisible()
  await expect(page.getByText('Al día')).toHaveCount(0)
})

test('el modo oscuro se elige en Configuración, y sigue al recargar y al cerrar sesión', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(tema(page)).toHaveAttribute('data-tema', 'claro')
  await page.getByRole('link', { name: 'Configuración', exact: true }).click()
  await page.getByRole('button', { name: 'Oscuro' }).click()
  await expect(tema(page)).toHaveAttribute('data-tema', 'oscuro')
  await expect(page.getByRole('button', { name: 'Oscuro' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(11, 18, 32)')
  await page.reload()
  await expect(tema(page)).toHaveAttribute('data-tema', 'oscuro')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('button', { name: 'Ingresar' })).toBeVisible()
  await expect(tema(page)).toHaveAttribute('data-tema', 'oscuro')
})

test('"Como el celular" sigue el ajuste del celular', async ({ page }) => {
  await simular(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await ingresar(page, ADMIN)
  await expect(tema(page)).toHaveAttribute('data-tema', 'claro')
  await page.getByRole('link', { name: 'Configuración', exact: true }).click()
  await page.getByRole('button', { name: 'Como el celular' }).click()
  await expect(tema(page)).toHaveAttribute('data-tema', 'oscuro')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(tema(page)).toHaveAttribute('data-tema', 'claro')
})
