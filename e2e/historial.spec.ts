import { expect, type Page, type Route, test } from '@playwright/test'
import { ADMIN, ingresar, OPERADOR, simularSupabase } from './supabaseFalso'

// Datos genéricos de prueba.
const AHORA = new Date().toISOString()
const tienda = (id: string, nombre: string) => ({
  id,
  nombre,
  responsable: null,
  telefono: null,
  direccion: null,
  zona: null,
  notas: null,
  activo: true,
  credito_autorizado: false,
  credito_autorizado_en: null,
  credito_motivo: null,
  modalidad: 'consignacion',
})
const TIENDAS = [tienda('t1', 'Tienda de la plaza')]
const MOVIMIENTOS = [
  {
    id: 12,
    fecha_hora: AHORA,
    usuario_id: OPERADOR.id,
    usuario: 'Omar',
    tabla: 'tiendas',
    registro_id: 't1',
    accion: 'autorizar crédito',
    datos_antes: { nombre: 'Tienda de la plaza', credito_autorizado: false, version: 1 },
    datos_despues: { nombre: 'Tienda de la plaza', credito_autorizado: true, version: 2 },
    motivo: 'Compra seguido',
  },
  {
    id: 11,
    fecha_hora: AHORA,
    usuario_id: OPERADOR.id,
    usuario: 'Omar',
    tabla: 'accesos',
    registro_id: OPERADOR.id,
    accion: 'iniciar sesión',
    datos_antes: null,
    datos_despues: { metodo: 'password' },
    motivo: null,
  },
]
const esObjeto = (ruta: Route) => (ruta.request().headers()['accept'] ?? '').includes('vnd.pgrst.object')

async function simular(page: Page) {
  const pedidos: Record<string, unknown>[] = []
  let exportaciones = 0
  await page.route('**/rest/v1/tiendas**', (ruta) => {
    const id = new URL(ruta.request().url()).searchParams.get('id')?.replace('eq.', '')
    return ruta.fulfill({ json: esObjeto(ruta) ? TIENDAS.find((t) => t.id === id) : TIENDAS })
  })
  // Lista de usuarios del filtro (el perfil propio lo simula supabaseFalso).
  await page.route('**/rest/v1/usuarios**', (ruta) =>
    ruta.request().url().includes('desactivado_en')
      ? ruta.fulfill({ json: [{ id: OPERADOR.id, nombre: 'Omar', rol: 'operador', activo: true }] })
      : ruta.fallback(),
  )
  await page.route('**/rest/v1/rpc/correos_usuarios', (ruta) => ruta.fulfill({ json: [] }))
  await page.route('**/rest/v1/configuracion**', (ruta) => ruta.fulfill({ json: [{ valor: { nombre: 'Mi negocio', moneda: 'Bs' } }] }))
  await page.route('**/rest/v1/rpc/consultar_historial', (ruta) => {
    pedidos.push(ruta.request().postDataJSON())
    return ruta.fulfill({ json: MOVIMIENTOS })
  })
  await page.route('**/rest/v1/rpc/estado_registro_accesos', (ruta) =>
    ruta.fulfill({ json: [{ ultimo_inicio_auth: AHORA, ultimo_registrado: AHORA }] }),
  )
  await page.route('**/rest/v1/registro_respaldos**', (ruta) =>
    ruta.fulfill({ json: [{ id: 1, fecha_hora: AHORA, tipo: 'nocturno', archivo: 'diarias/x.sql.gz.age', bytes: 20480 }] }),
  )
  await page.route('**/rest/v1/rpc/exportar_datos', (ruta) => {
    exportaciones++
    return ruta.fulfill({ json: { generado_en: AHORA, tablas: { tiendas: TIENDAS } } })
  })
  return { pedidos, exportaciones: () => exportaciones }
}

test.beforeEach(async ({ page }) => {
  await simularSupabase(page)
})

test('el administrador consulta el historial con filtros y ve qué cambió', async ({ page }) => {
  const { pedidos } = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/configuracion/historial')
  const lista = page.getByRole('list', { name: 'Movimientos' })
  await expect(lista).toContainText('Tienda · Tienda de la plaza: autorizar crédito')
  await expect(lista).toContainText('Motivo: Compra seguido')
  await expect(lista).toContainText('Acceso: iniciar sesión')
  await lista.getByRole('button', { name: 'Ver detalle (1)' }).first().click()
  await expect(lista.getByRole('table')).toContainText('credito_autorizado')

  await page.getByLabel('Usuario').selectOption(OPERADOR.id)
  await page.getByLabel('Tienda').selectOption('t1')
  await page.getByLabel('Tipo de operación').selectOption('tiendas')
  await expect.poll(() => pedidos.at(-1)).toMatchObject({ p_usuario_id: OPERADOR.id, p_tienda_id: 't1', p_tablas: ['tiendas'] })
})

test('respaldo: estado de la copia nocturna y del registro de accesos, y descarga con aviso', async ({ page }) => {
  const r = await simular(page)
  await ingresar(page, ADMIN)
  await expect(page.getByRole('heading', { name: 'Hola, Ana' })).toBeVisible()
  await page.goto('/configuracion/respaldo')
  await expect(page.getByText('Al día')).toBeVisible()
  await expect(page.getByText('Activo', { exact: true })).toBeVisible()
  const descargar = page.getByRole('button', { name: 'Descargar copia' })
  await expect(descargar).toBeDisabled()
  await page.getByLabel('Entiendo que el archivo contiene datos financieros').check()
  const descarga = page.waitForEvent('download')
  await descargar.click()
  expect((await descarga).suggestedFilename()).toMatch(/^copia-datos-\d{4}-\d{2}-\d{2}\.json$/)
  expect(r.exportaciones()).toBe(1)
})

test('el operador no entra al historial ni al respaldo', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  for (const ruta of ['/configuracion/historial', '/configuracion/respaldo']) {
    await page.goto(ruta)
    await expect(page).toHaveURL(/sin-permiso/)
  }
})

test('sin conexión se ven las copias guardadas de la tienda, y al cerrar sesión se borran', async ({ page }) => {
  await simular(page)
  await ingresar(page, OPERADOR)
  await expect(page.getByRole('heading', { name: 'Hola, Omar' })).toBeVisible()
  await page.goto('/tiendas')
  await expect(page.getByText('Tienda de la plaza')).toBeVisible()
  // La copia se guarda unos segundos después.
  const copia = () =>
    page.evaluate(
      () =>
        new Promise<string | null>((listo) => {
          const pedido = indexedDB.open('sdv-datos')
          pedido.onsuccess = () => {
            const db = pedido.result
            if (!db.objectStoreNames.contains('consultas')) return listo(null)
            const leer = db.transaction('consultas').objectStore('consultas').get('consultas')
            leer.onsuccess = () => listo((leer.result as string | undefined) ?? null)
          }
        }),
    )
  await expect.poll(copia, { timeout: 10_000 }).toContain('Tienda de la plaza')

  // Sin conexión: Supabase no responde y el celular avisa que no hay internet.
  await page.unroute('**/rest/v1/tiendas**')
  await page.route('**/rest/v1/tiendas**', (ruta) => ruta.abort('internetdisconnected'))
  // window.name se conserva al recargar: sirve para simular que el celular está sin internet.
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => window.name !== 'sin-red' }))
  await page.evaluate(() => (window.name = 'sin-red'))
  await page.reload()
  await expect(page.getByText('Tienda de la plaza')).toBeVisible()
  await expect(page.getByText(/sin conexión/i).first()).toBeVisible()

  // Al cerrar sesión no queda ninguna copia en el celular.
  await page.evaluate(() => (window.name = ''))
  await page.goto('/configuracion')
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/ingresar/)
  // Puede no quedar nada guardado (null) o una copia nueva sin datos del negocio.
  await expect.poll(async () => (await copia()) ?? '', { timeout: 10_000 }).not.toContain('Tienda de la plaza')
})
