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
