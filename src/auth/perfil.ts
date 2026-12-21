import type { SupabaseClient } from '@supabase/supabase-js'
import { PREFIJO } from '../lib/datosLocales'
import type { Perfil } from './tipos'

const CLAVE_PERFIL = `${PREFIJO}perfil`
const COLUMNAS = 'id, nombre, rol, activo, puede_vender_credito, puede_registrar_pagos, puede_ver_deudas, puede_dar_descuentos'

export type ResultadoPerfil = { tipo: 'ok'; perfil: Perfil } | { tipo: 'sin_acceso' } | { tipo: 'sin_conexion' }

/** Lee el perfil vigente del usuario desde la base de datos. */
export async function leerPerfil(cliente: SupabaseClient, usuarioId: string): Promise<ResultadoPerfil> {
  const { data, error } = await cliente.from('usuarios').select(COLUMNAS).eq('id', usuarioId).maybeSingle()
  if (error) {
    // Un error de red no dice nada sobre los permisos: se trata como "sin conexión".
    const esDeRed = !navigator.onLine || /fetch|network|Failed to/i.test(error.message)
    return esDeRed ? { tipo: 'sin_conexion' } : { tipo: 'sin_acceso' }
  }
  if (!data || !data.activo) return { tipo: 'sin_acceso' }
  return { tipo: 'ok', perfil: data as Perfil }
}

/**
 * Copia del último perfil leído, solo para dibujar la navegación sin conexión.
 * Es una copia, no un permiso vigente: nunca habilita operaciones.
 */
export function guardarCopiaPerfil(perfil: Perfil) {
  localStorage.setItem(CLAVE_PERFIL, JSON.stringify(perfil))
}

export function leerCopiaPerfil(usuarioId: string): Perfil | null {
  try {
    const copia = JSON.parse(localStorage.getItem(CLAVE_PERFIL) ?? 'null') as Perfil | null
    return copia && copia.id === usuarioId ? copia : null
  } catch {
    return null
  }
}
