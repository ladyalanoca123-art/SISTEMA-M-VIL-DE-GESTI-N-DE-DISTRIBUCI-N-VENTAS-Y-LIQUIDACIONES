import { clear, createStore } from 'idb-keyval'

/**
 * Datos que la app guarda en el celular (Capa 1, apartado 7.5).
 *
 * - Copias de consultas (IndexedDB, ver cacheConsultas.ts): copias de consultas
 *   anteriores, no permisos vigentes. Caducan a las 24 horas.
 * - Marcas propias en localStorage con el prefijo "sdv.".
 * - Sesión de Supabase en localStorage con el prefijo "sb-".
 *
 * El service worker solo guarda los archivos de la app, nunca datos del negocio,
 * así que su caché no se borra aquí.
 */

export const PREFIJO = 'sdv.'
export const CLAVE_PROPIETARIO = `${PREFIJO}propietario`
export const CLAVE_ULTIMA_ACTIVIDAD = `${PREFIJO}ultimaActividad`
const NOMBRE_BASE_IDB = 'sdv-datos'

let almacen: ReturnType<typeof createStore> | null = null
export function almacenConsultas() {
  if (typeof indexedDB === 'undefined') return null
  almacen ??= createStore(NOMBRE_BASE_IDB, 'consultas')
  return almacen
}

function borrarClaves(storage: Storage, debeBorrar: (clave: string) => boolean) {
  const claves: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const clave = storage.key(i)
    if (clave && debeBorrar(clave)) claves.push(clave)
  }
  claves.forEach((clave) => storage.removeItem(clave))
}

/** Borra las copias de consultas, borradores y marcas de la app. No toca la sesión. */
export async function borrarDatosDeLaApp(): Promise<void> {
  borrarClaves(localStorage, (clave) => clave.startsWith(PREFIJO))
  sessionStorage.clear()
  const store = almacenConsultas()
  if (store) {
    try {
      await clear(store)
    } catch {
      // Si IndexedDB no está disponible no hay nada que borrar.
    }
  }
}

/** Borra todo lo de la app en el navegador, incluida la sesión guardada. */
export async function borrarTodo(): Promise<void> {
  await borrarDatosDeLaApp()
  borrarClaves(localStorage, (clave) => clave.startsWith('sb-'))
}

/**
 * Cambio de usuario: si los datos guardados son de otro usuario, se borran
 * antes de cargar nada (7.5). Después se marca al usuario actual como dueño.
 */
export async function asegurarPropietario(usuarioId: string): Promise<boolean> {
  const anterior = localStorage.getItem(CLAVE_PROPIETARIO)
  const cambio = anterior !== null && anterior !== usuarioId
  if (cambio) await borrarDatosDeLaApp()
  localStorage.setItem(CLAVE_PROPIETARIO, usuarioId)
  return cambio
}

export function registrarActividad(ahora: number = Date.now()): void {
  localStorage.setItem(CLAVE_ULTIMA_ACTIVIDAD, String(ahora))
}

export function inactividadVencida(minutos: number, ahora: number = Date.now()): boolean {
  const valor = Number(localStorage.getItem(CLAVE_ULTIMA_ACTIVIDAD))
  if (!valor) return false
  return ahora - valor > minutos * 60_000
}
