import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import type { Query } from '@tanstack/react-query'
import { del, get, set } from 'idb-keyval'
import { almacenConsultas, CLAVE_PROPIETARIO } from './datosLocales'

/**
 * Copias de consultas en el celular para abrir la app sin conexión (Capa 1, 7.5).
 *
 * - Solo se guardan las listas operativas que el usuario ya pudo ver con sus permisos.
 *   Costos, ganancias, liquidaciones, reportes, historial y usuarios nunca se guardan en disco.
 * - Cada copia es del usuario dueño del celular (se borra al cerrar sesión o al cambiar de usuario)
 *   y caduca a las 24 horas: una copia más vieja no se muestra.
 * - Son copias, no permisos: toda confirmación vuelve a pasar por la base de datos.
 */
export const HORAS_CADUCIDAD = 24
export const MAX_EDAD = HORAS_CADUCIDAD * 3_600_000

export const CONSULTAS_GUARDABLES = new Set([
  'productos',
  'tiendas',
  'catalogo',
  'negocio',
  'mercaderia',
  'distribuciones',
  'ventas',
  'devoluciones',
  'pagos',
  'descuentos',
  'parametros',
])

export function debeGuardarse(q: Pick<Query, 'queryKey' | 'state'>, ahora = Date.now()): boolean {
  return (
    q.state.status === 'success' &&
    typeof q.queryKey[0] === 'string' &&
    CONSULTAS_GUARDABLES.has(q.queryKey[0]) &&
    ahora - q.state.dataUpdatedAt < MAX_EDAD
  )
}

/** Marca del dueño: si cambia el usuario, las copias anteriores se descartan. */
export const duenoDeLasCopias = () => (typeof localStorage === 'undefined' ? '' : (localStorage.getItem(CLAVE_PROPIETARIO) ?? ''))

const sinAlmacen = { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} }

export function crearPersistidor() {
  const store = almacenConsultas()
  return createAsyncStoragePersister({
    key: 'consultas',
    storage: store
      ? {
          getItem: (k: string) => get<string>(k, store).then((v) => v ?? null),
          setItem: (k: string, v: string) => set(k, v, store),
          removeItem: (k: string) => del(k, store),
        }
      : sinAlmacen,
    throttleTime: 2000,
  })
}
