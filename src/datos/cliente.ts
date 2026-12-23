import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { ErrorDatos } from './errores'

export function cliente(): SupabaseClient {
  if (!supabase) throw new Error('Supabase no está configurado')
  return supabase
}

/** Devuelve los datos o lanza un error con un mensaje claro. */
export function exigir<T>(resultado: { data: T | null; error: { code?: string; message?: string } | null }): T {
  if (resultado.error) throw new ErrorDatos(resultado.error)
  return resultado.data as T
}

/** Opción de `update` para que la base de datos diga cuántas filas cambió. */
export const CONTAR = { count: 'exact' } as const

/** Un `update` sin permiso no da error: solo no cambia ninguna fila. Aquí se trata como error, para no avisar que se guardó. */
export function exigirCambio(resultado: { data: null; count: number | null; error: { code?: string; message?: string } | null }) {
  exigir(resultado)
  if (resultado.count === 0) throw new Error('No se guardó el cambio. Vuelve a abrir la pantalla e inténtalo de nuevo.')
}
