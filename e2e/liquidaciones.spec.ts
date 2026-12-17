import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba: un proveedor y una liquidación por lo vendido con ganancia por margen.
const AYER = new Date(Date.now() - 86_400_000).toISOString()
const HOY = new Date().toISOString()
const PROVEEDOR = { id: 'v1', nombre: 'Empresa de prueba', identificacion_fiscal: null, contacto: null, telefono: null, activo: true }
const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')

const linea = (id: string, producto: string, nombre: string, cantidad: number, base: number, empresa: number) => ({
  id,
  origen_tipo: 'detalle_venta',
  documento_numero: 3,
  fecha: AYER,
  producto_id: producto,
  cantidad,
  monto_base: base,
  costo_unitario: empresa / cantidad,
  importe_empresa: empresa,
  ganancia: base - empresa,
  productos: { codigo: producto.toUpperCase(), nombre, unidad: 'UNIDAD' },
})

async function simular(
  page: Page,
  {
    config = { base_liquidacion: 'vendido', tipo_ganancia: 'margen', porcentaje_comision: null } as Record<string, unknown>,
    faltaCosto = false,
  } = {},
) {
  const llamadas: Record<string, Record<string, unknown>[]> = { generar: [], cerrar: [], pago: [], config: [] }
  const estado = { liq: 'abierta', pagado: 0 }
  const liquidacion = () => ({
    id: 'l1',
    numero: 1,
    proveedor_id: 'v1',
    desde: AYER,
    hasta: HOY,
    base_calculo: 'vendido',
    tipo_ganancia: 'margen',
    porcentaje_comision: null,
    observacion: null,
    estado: estado.liq,
    creado_en: AYER,
    cerrado_en: estado.liq === 'cerrada' ? HOY : null,
    anulado_en: null,
    motivo_anulacion: null,
    proveedores: { nombre: 'Empresa de prueba' },
    detalle_liquidacion: [linea('d1', 'p1', 'Artículo A', 5, 50, 30), linea('d2', 'p2', 'Artículo B', 2, 10, 6)],
    pagos_empresa: estado.pagado
      ? [
          {
            id: 'pe1',
            numero: 1,
            fecha: HOY,
            monto: estado.pagado,
            referencia: null,
            estado: 'confirmado',
            motivo_anulacion: null,
            medios_pago: { nombre: 'Efectivo' },
          },
        ]
      : [],
  })
  await page.route('**/rest/v1/configuracion**', (r) => r.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/medios_pago**', (r) => r.fulfill({ json: [{ id: 'm1', nombre: 'Efectivo', activo: true }] }))
  await page.route('**/rest/v1/proveedores**', (r) => r.fulfill({ json: [PROVEEDOR] }))
  await page.route('**/rest/v1/rpc/proveedores_liquidacion', (r) => r.fulfill({ json: [{ id: 'v1', ...config }] }))
  await page.route('**/rest/v1/rpc/configurar_liquidacion_proveedor', async (r) => {
    llamadas.config.push(r.request().postDataJSON())
    await r.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/liquidaciones**', (r) => r.fulfill({ json: esObjeto(r) ? liquidacion() : [liquidacion()] }))
  await page.route('**/rest/v1/liquidaciones_estado**', (r) =>
    r.fulfill({
      json: [
        {
          liquidacion_id: 'l1',
          total_base: 60,
          total_empresa: 36,
          total_ganancia: 24,
          lineas: 2,
          pagado: estado.pagado,
          saldo: 36 - estado.pagado,
          estado_pago:
            estado.liq !== 'cerrada' ? null : estado.pagado === 0 ? 'sin_pagos' : estado.pagado < 36 ? 'pagada_parcialmente' : 'pagada',
        },
      ],
    }),
  )
  await page.route('**/rest/v1/por_pagar_empresa**', (r) =>
    r.fulfill({ json: estado.liq === 'cerrada' ? [{ proveedor_id: 'v1', por_pagar: 36 - estado.pagado }] : [] }),
  )
  await page.route('**/rest/v1/rpc/generar_liquidacion', async (r) => {
    const datos = r.request().postDataJSON()
    llamadas.generar.push(datos)
    if (faltaCosto && !datos.p_costos.p2) {
      await r.fulfill({
        status: 400,
        json: {
          code: 'SDV02',
          message: 'Falta el costo de la empresa de algunos productos: escríbelo para poder liquidar',
          details: JSON.stringify([{ producto_id: 'p2', codigo: 'P2', nombre: 'Artículo B' }]),
        },
      })
      return
    }
    await r.fulfill({ json: 'l1' })
  })
  await page.route('**/rest/v1/rpc/cerrar_liquidacion', async (r) => {
    llamadas.cerrar.push(r.request().postDataJSON())
    estado.liq = 'cerrada'
    await r.fulfill({ status: 204 })
  })
  await page.route('**/rest/v1/rpc/registrar_pago_empresa', async (r) => {
    const datos = r.request().postDataJSON()
    llamadas.pago.push(datos)
    estado.pagado += datos.p_monto
    await r.fulfill({ json: 'pe1' })
  })
  return llamadas
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('el administrador define cómo se liquida con un proveedor, sin valores por defecto', async ({ page }) => {
  const llamadas = await simular(page, { config: { base_liquidacion: null, tipo_ganancia: null, porcentaje_comision: null } })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/configuracion/proveedores')
  await page.getByRole('button', { name: /Empresa de prueba/ }).click()
  const form = page.getByRole('form', { name: 'Liquidación con este proveedor' })
  await expect(form.getByLabel('¿Cuándo se le debe a la empresa?')).toHaveValue('')
  await expect(form.getByLabel('¿Cómo se calcula la ganancia?')).toHaveValue('')
  await form.getByLabel('¿Cuándo se le debe a la empresa?').selectOption('vendido')
  await form.getByLabel('¿Cómo se calcula la ganancia?').selectOption('comision')
  await expect(form.getByRole('button', { name: 'Guardar forma de liquidar' })).toBeDisabled()
  await form.getByLabel('Porcentaje de comisión').fill('12,5')
  await form.getByRole('button', { name: 'Guardar forma de liquidar' }).click()
  await expect.poll(() => llamadas.config.length).toBe(1)
  expect(llamadas.config[0]).toEqual({ p_proveedor_id: 'v1', p_base: 'vendido', p_tipo_ganancia: 'comision', p_porcentaje: 12.5 })
})

test('sin forma de liquidar definida no se puede calcular una liquidación', async ({ page }) => {
  await simular(page, { config: { base_liquidacion: null, tipo_ganancia: null, porcentaje_comision: null } })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/reportes/liquidaciones/nueva')
  await expect(page.getByText('Falta definir cómo se liquida con este proveedor.')).toBeVisible()
  await page.getByLabel('Desde').fill('2026-12-01')
  await expect(page.getByRole('button', { name: 'Calcular liquidación' })).toBeDisabled()
})

test('calcular, cerrar y pagar una liquidación; pide el costo que falta', async ({ page }) => {
  const llamadas = await simular(page, { faltaCosto: true })
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/reportes')
  await page.getByRole('link', { name: /Liquidaciones y pagos a la empresa/ }).click()
  await page.getByRole('link', { name: '+ Nueva' }).click()
  await expect(page.getByText('Por lo vendido')).toBeVisible()
  await page.getByLabel('Desde').fill('2026-12-01')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  await expect(page.getByText('Falta el costo de la empresa')).toBeVisible()
  await page.getByLabel('Costo de la empresa por unidad de P2 · Artículo B').fill('3')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  await expect.poll(() => llamadas.generar.length).toBe(2)
  expect(llamadas.generar[1]).toMatchObject({ p_proveedor_id: 'v1', p_costos: { p2: 3 } })
  expect(llamadas.generar[1].p_clave).not.toBe(llamadas.generar[0].p_clave)

  await expect(page).toHaveURL(/\/reportes\/liquidaciones\/l1$/)
  await expect(page.getByLabel('Para la empresa')).toHaveText('Bs 36,00')
  await expect(page.getByLabel('Ganancia')).toHaveText('Bs 24,00')
  await expect(page.getByRole('table', { name: 'Liquidación por producto' })).toContainText('Artículo B')
  await page.getByRole('button', { name: 'Cerrar liquidación' }).click()
  await page.getByRole('button', { name: 'Sí, cerrar' }).click()
  await expect.poll(() => llamadas.cerrar.length).toBe(1)

  await page.getByRole('button', { name: 'Registrar pago a la empresa' }).click()
  const form = page.getByRole('form', { name: 'Registrar pago a la empresa' })
  await form.getByLabel('Monto pagado a la empresa').fill('40')
  await expect(form.getByText('No puede superar el saldo')).toBeVisible()
  await form.getByLabel('Monto pagado a la empresa').fill('20')
  await form.getByLabel('Medio de pago').selectOption('m1')
  await form.getByRole('button', { name: 'Confirmar pago' }).click()
  await expect.poll(() => llamadas.pago.length).toBe(1)
  expect(llamadas.pago[0]).toMatchObject({ p_liquidacion_id: 'l1', p_monto: 20, p_medio_pago_id: 'm1' })
  await expect(page.getByLabel('Saldo por pagar')).toHaveText('Bs 16,00')
  await expect(page.getByRole('button', { name: 'PDF de la liquidación' })).toBeEnabled()

  await page.goto('/reportes/liquidaciones')
  await expect(page.getByLabel('Por pagar a cada empresa')).toContainText('Bs 16,00')
})

test('un operador no entra a las liquidaciones', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/reportes')
  await expect(page.getByRole('link', { name: /Liquidaciones/ })).toHaveCount(0)
  await page.goto('/reportes/liquidaciones')
  await expect(page).toHaveURL(/sin-permiso/)
})

test('las pantallas de liquidación caben en el celular', async ({ page }) => {
  await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  for (const ruta of ['/reportes', '/reportes/liquidaciones', '/reportes/liquidaciones/nueva', '/reportes/liquidaciones/l1']) {
    await page.goto(ruta)
    await expect(page.getByRole('heading').first()).toBeVisible()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(desborde, `desborde horizontal en ${ruta}`).toBeLessThanOrEqual(0)
  }
})
