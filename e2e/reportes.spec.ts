import { expect, type Page, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const HOY = new Date().toISOString()

async function simular(page: Page) {
  const llamadas: Record<string, Record<string, unknown>[]> = { general: [] }
  await page.route('**/rest/v1/configuracion**', (r) => r.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/rpc/reporte_general', async (r) => {
    const datos = r.request().postDataJSON()
    llamadas.general.push(datos)
    await r.fulfill({
      json: [
        {
          entregado: 500,
          vendido_contado: 120,
          vendido_credito: 300,
          vendido_total: 420,
          ventas: 4,
          devuelto: 20,
          cobrado: 200,
          cobrado_contado: 120,
          cobrado_cuotas: 80,
          pendiente_cobro: 220,
          tiendas_con_deuda: 2,
        },
      ],
    })
  })
  await page.route('**/rest/v1/rpc/reporte_por_tienda', (r) =>
    r.fulfill({
      json: [
        {
          tienda_id: 't1',
          tienda: 'Tienda Norte',
          entregado: 300,
          vendido_contado: 100,
          vendido_credito: 200,
          devuelto: 10,
          cobrado: 150,
          deuda: 150,
        },
        {
          tienda_id: 't2',
          tienda: 'Tienda Sur',
          entregado: 200,
          vendido_contado: 20,
          vendido_credito: 100,
          devuelto: 10,
          cobrado: 50,
          deuda: 70,
        },
      ],
    }),
  )
  await page.route('**/rest/v1/rpc/reporte_ganancias', (r) =>
    r.fulfill({
      json: [
        {
          proveedor_id: 'v1',
          proveedor: 'Empresa de prueba',
          base_liquidacion: 'vendido',
          tipo_ganancia: 'margen',
          porcentaje_comision: null,
          base_liquidada: 100,
          ganancia_liquidada: 30,
          base_pendiente: 320,
          ganancia_estimada: 90,
          base_sin_dato: 0,
        },
      ],
    }),
  )
  await page.route('**/rest/v1/por_pagar_empresa**', (r) => r.fulfill({ json: [{ proveedor_id: 'v1', por_pagar: 75 }] }))
  await page.route('**/rest/v1/rpc/alertas_inicio', (r) =>
    r.fulfill({
      json: [
        { tipo: 'liquidaciones_abiertas', cantidad: 1, detalle: null },
        { tipo: 'deuda_antigua', cantidad: 45, detalle: 'Tienda Sur' },
      ],
    }),
  )
  await page.route('**/rest/v1/rpc/ultimos_movimientos', (r) =>
    r.fulfill({
      json: [{ tipo: 'venta', documento_id: 'v9', numero: 9, fecha: HOY, tienda: 'Tienda Norte', monto: 120, detalle: 'contado' }],
    }),
  )
  return llamadas
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('Inicio muestra indicadores, alertas y últimos movimientos', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  const mes = page.getByRole('region', { name: 'Este mes' })
  await expect(mes).toContainText('Vendido al crédito')
  await expect(mes).toContainText('Bs 300,00')
  await expect(mes).toContainText('Por pagar a la empresa')
  await expect(mes).toContainText('Bs 75,00')
  await expect(mes).toContainText('Bs 120,00') // ganancia: 30 liquidada + 90 estimada
  await expect(page.getByRole('list', { name: 'Alertas' })).toContainText('Tienda Sur tiene una venta con saldo desde hace 45 días')
  await expect(page.getByRole('list', { name: 'Últimos movimientos' })).toContainText('Venta VEN-000009 · Tienda Norte')
})

test('reporte general con filtro de período y exportación a Excel y PDF', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/reportes')
  await page.getByRole('link', { name: /^General/ }).click()
  const tabla = page.getByRole('table', { name: 'Reporte general' })
  await expect(tabla).toContainText('Total vendido')
  await expect(tabla).toContainText('Bs 420,00')
  await expect(tabla).toContainText('Pendiente de cobro (a hoy)')

  const antes = llamadas.general.length
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect.poll(() => llamadas.general.length).toBeGreaterThan(antes)
  const ultima = llamadas.general.at(-1)!
  const desde = new Date(ultima.p_desde as string)
  const hasta = new Date(ultima.p_hasta as string)
  expect(desde.getDate()).toBe(1)
  expect(hasta.getDate()).toBe(1)
  expect((hasta.getMonth() - desde.getMonth() + 12) % 12).toBe(1)

  const [excel] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()])
  expect(excel.suggestedFilename()).toMatch(/^reporte-general-.*\.xlsx$/)
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar PDF' }).click()])
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/)
})

test('reporte por tienda con fila de totales', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/reportes/tiendas')
  const tabla = page.getByRole('table', { name: 'Reporte por tienda' })
  await expect(tabla).toContainText('Tienda Norte')
  await expect(tabla.locator('tfoot')).toContainText('Total')
  await expect(tabla.locator('tfoot')).toContainText('Bs 220,00') // deuda 150 + 70
})

test('reporte por tienda: elegir tiendas cambia la tabla, el total y el archivo', async ({ page }) => {
  await simular(page)
  const tienda = (id: string, nombre: string, direccion: string) => ({ id, nombre, direccion, responsable: null, activo: true })
  await page.route('**/rest/v1/tiendas**', (r) =>
    r.fulfill({ json: [tienda('t3', 'Tienda Este', 'Mercado'), tienda('t1', 'Tienda Norte', 'Centro'), tienda('t2', 'Tienda Sur', 'Centro')] }),
  )
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/reportes/tiendas')
  const tabla = page.getByRole('table', { name: 'Reporte por tienda' })
  const pie = tabla.locator('tfoot')
  await expect(page.getByText('Todas las tiendas')).toBeVisible()
  await expect(pie).toContainText('Bs 500,00') // entregado 300 + 200

  await page.getByRole('button', { name: 'Elegir tiendas' }).click()
  await page.getByLabel('Tienda Sur').check()
  await expect(tabla).not.toContainText('Tienda Norte')
  await expect(pie).toContainText('Bs 200,00')
  await expect(pie).toContainText('Bs 70,00')

  await page.getByLabel('Buscar por nombre, responsable o dirección').fill('mercado')
  await page.getByLabel('Tienda Este').check()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByText('2 tiendas elegidas', { exact: true })).toBeVisible()
  await expect(page.getByText('Elegidas sin datos en este período: Tienda Este.')).toBeVisible()

  // La selección se mantiene al cambiar el período.
  await page.getByRole('button', { name: 'Mes anterior' }).click()
  await expect(tabla).toContainText('Tienda Sur')
  await expect(tabla).not.toContainText('Tienda Norte')

  const [excel] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exportar Excel' }).click()])
  expect(excel.suggestedFilename()).toMatch(/2-tiendas-elegidas\.xlsx$/)

  await page.getByRole('button', { name: 'Quitar selección y ver todas' }).click()
  await expect(pie).toContainText('Bs 500,00')
})

test('un operador sin permisos no ve deudas ni ganancias', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Este mes' })).not.toContainText('Ganancia')
  await page.goto('/reportes')
  const lista = page.getByRole('list', { name: 'Reportes disponibles' })
  await expect(lista).toContainText('Por producto')
  await expect(lista).not.toContainText('Deudas')
  await expect(lista).not.toContainText('Ganancias')
  await page.goto('/reportes/ganancias')
  await expect(page).toHaveURL(/sin-permiso/)
})

test('las pantallas de reportes caben en el celular', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  for (const ruta of ['/', '/reportes', '/reportes/general', '/reportes/tiendas', '/reportes/ganancias']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
