import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba: una venta al crédito de 1000 con un pago previo de 200.
const AYER = new Date(Date.now() - 86_400_000).toISOString()
const TIENDA = {
  id: 'tf',
  nombre: 'Tienda en firme',
  responsable: null,
  telefono: null,
  direccion: null,
  zona: null,
  notas: null,
  activo: true,
  credito_autorizado: true,
  credito_autorizado_en: AYER,
  credito_motivo: null,
  modalidad: 'firme',
}
const VENTA = {
  id: 'v1',
  numero: 3,
  tienda_id: 'tf',
  condicion_pago: 'credito',
  distribucion_id: null,
  total: 1000,
  observacion: null,
  estado: 'confirmada',
  creado_por: 'u1',
  creado_en: AYER,
  confirmado_en: AYER,
  anulado_en: null,
  motivo_anulacion: null,
  tiendas: { nombre: 'Tienda en firme' },
  detalle_venta: [
    {
      id: 'l1',
      producto_id: 'pa',
      cantidad: 10,
      precio_unitario: 100,
      subtotal: 1000,
      productos: { codigo: 'A-1', nombre: 'Artículo A', unidad: 'UNIDAD' },
    },
  ],
  cobros: [],
}
const pago = (n: number, monto: number) => ({
  aplicacion_id: `a${n}`,
  cobro_id: `c${n}`,
  numero_cobro: n,
  fecha: AYER,
  monto,
  medio_pago_id: 'm1',
  referencia: null,
  es_contado: false,
  estado: 'confirmado',
  anulado_en: null,
  motivo_anulacion: null,
  numero_pago: n,
})

const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')

async function simular(page: Page, { pagos = [pago(1, 200)], maximo = 4 as number | null } = {}) {
  const llamadas: Record<string, Record<string, unknown>[]> = { pago: [], maximo: [] }
  const pagado = () => pagos.reduce((s, p) => s + p.monto, 0)
  await page.route('**/rest/v1/tiendas**', (ruta) => ruta.fulfill({ json: esObjeto(ruta) ? TIENDA : [TIENDA] }))
  await page.route('**/rest/v1/configuracion**', (ruta) => ruta.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/medios_pago**', (ruta) => ruta.fulfill({ json: [{ id: 'm1', nombre: 'Efectivo', activo: true }] }))
  await page.route('**/rest/v1/mercaderia_en_poder**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/distribuciones**', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/ventas**', (ruta) => ruta.fulfill({ json: esObjeto(ruta) ? VENTA : [VENTA] }))
  await page.route('**/rest/v1/ventas_estado_pago**', (ruta) => {
    const saldo = 1000 - pagado()
    return ruta.fulfill({
      json: [
        { venta_id: 'v1', pagado: pagado(), saldo, estado_pago: saldo === 0 ? 'pagado' : pagado() > 0 ? 'pago_parcial' : 'pendiente' },
      ],
    })
  })
  await page.route('**/rest/v1/pagos_venta**', (ruta) => ruta.fulfill({ json: pagos }))
  await page.route('**/rest/v1/deudas_tiendas**', (ruta) =>
    ruta.fulfill({
      json: [{ tienda_id: 'tf', deuda: 1000 - pagado(), ventas_pendientes: 1, ventas_pago_parcial: 1, venta_pendiente_mas_antigua: AYER }],
    }),
  )
  await page.route('**/rest/v1/cobros**', (ruta) =>
    ruta.fulfill({
      json: esObjeto(ruta)
        ? { numero: 8 }
        : pagos.map((p) => ({
            id: p.cobro_id,
            numero: p.numero_cobro,
            tienda_id: 'tf',
            fecha: p.fecha,
            monto: p.monto,
            referencia: null,
            venta_contado_id: null,
            estado: 'confirmado',
            motivo_anulacion: null,
            tiendas: { nombre: 'Tienda en firme' },
            medios_pago: { nombre: 'Efectivo' },
            aplicacion_cobro: [{ venta_id: 'v1', anulado_en: null }],
          })),
    }),
  )
  await page.route('**/rest/v1/rpc/max_pagos_por_venta', (ruta) => ruta.fulfill({ json: maximo }))
  await page.route('**/rest/v1/rpc/guardar_max_pagos', async (ruta) => {
    llamadas.maximo.push(ruta.request().postDataJSON())
    await ruta.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/rpc/registrar_pago', async (ruta) => {
    const datos = ruta.request().postDataJSON()
    llamadas.pago.push(datos)
    pagos.push(pago(pagos.length + 1, datos.p_monto))
    await ruta.fulfill({ json: 'c-nuevo' })
  })
  return llamadas
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('registrar un pago parcial muestra el saldo nuevo y los 6 datos del pago', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/ventas/ventas/v1')
  await expect(page.getByLabel('Saldo pendiente')).toHaveText('Bs 800,00')
  await expect(page.getByRole('list', { name: 'Historial de pagos' })).toContainText('Pago n.º 1')
  await expect(page.getByText('Pago 2 de 4 como máximo.')).toBeVisible()

  await page.getByRole('button', { name: 'Registrar pago' }).click()
  const formulario = page.getByRole('form', { name: 'Registrar pago' })
  await formulario.getByLabel('Monto del pago').fill('900')
  await expect(formulario.getByText('El pago no puede superar el saldo')).toBeVisible()
  await formulario.getByLabel('Monto del pago').fill('300')
  await formulario.getByLabel('Medio de pago').selectOption('m1')
  await expect(formulario.getByText('el saldo quedará en')).toContainText('Bs 500,00')
  await formulario.getByRole('button', { name: 'Confirmar pago' }).click()

  await expect.poll(() => llamadas.pago.length).toBe(1)
  expect(llamadas.pago[0]).toMatchObject({ p_venta_id: 'v1', p_monto: 300, p_medio_pago_id: 'm1' })
  const resumen = page.getByRole('region', { name: 'Resumen del pago' })
  await expect(resumen).toContainText('Bs 1000,00')
  await expect(resumen).toContainText('Bs 200,00')
  await expect(resumen).toContainText('Bs 300,00')
  await expect(resumen).toContainText('Pago parcial')
  await expect(page.getByLabel('Saldo pendiente')).toHaveText('Bs 500,00')
  await expect(resumen.getByRole('button', { name: 'Comprobante PDF' })).toBeEnabled()
})

test('al llegar al máximo de pagos no se puede registrar otro', async ({ page }) => {
  await simular(page, { pagos: [pago(1, 100), pago(2, 100), pago(3, 100), pago(4, 100)] })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/ventas/ventas/v1')
  await expect(page.getByLabel('Saldo pendiente')).toHaveText('Bs 600,00')
  await expect(page.getByRole('button', { name: 'Registrar pago' })).toBeDisabled()
  await expect(page.getByText('Esta venta ya tiene el máximo de 4 pagos.')).toBeVisible()
})

test('la deuda se ve en la tienda y en la lista de tiendas', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/tiendas')
  await expect(page.getByText('Deuda total de las tiendas: Bs 800,00')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Lista de tiendas' })).toContainText('Debe Bs 800,00')
  await page.goto('/tiendas/tf')
  await expect(page.getByLabel('Deuda de la tienda')).toHaveText('Bs 800,00')
  await expect(page.getByRole('list', { name: 'Ventas con saldo' })).toContainText('VEN-000003')
  await expect(page.getByRole('list', { name: 'Pagos de la tienda' })).toContainText('Bs 200,00')
})

test('un operador sin permiso no ve deudas ni pagos', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/tiendas/tf')
  await expect(page.getByRole('heading', { name: 'Tienda en firme' })).toBeVisible()
  await expect(page.getByText('Deuda y pagos')).toHaveCount(0)
  await page.goto('/ventas?tipo=cobros')
  await expect(page.getByText('No tienes permiso para ver pagos y deudas.')).toBeVisible()
})

test('el administrador cambia el máximo de pagos por venta', async ({ page }) => {
  const llamadas = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/configuracion/parametros')
  await expect(page.getByLabel('Máximo de pagos por venta')).toHaveValue('4')
  await page.getByLabel('Máximo de pagos por venta').fill('6')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => llamadas.maximo.length).toBe(1)
  expect(llamadas.maximo[0]).toEqual({ p_max: 6 })
  await page.getByLabel('Sin límite de pagos').check()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => llamadas.maximo.length).toBe(2)
  expect(llamadas.maximo[1]).toEqual({ p_max: null })
})

test('las pantallas de pagos caben en el celular', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  for (const ruta of ['/ventas/ventas/v1', '/ventas?tipo=cobros', '/tiendas/tf', '/tiendas', '/configuracion/parametros']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
