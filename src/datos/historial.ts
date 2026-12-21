import { cliente, exigir } from './cliente'

export interface RegistroHistorial {
  id: number
  fecha_hora: string
  usuario_id: string | null
  usuario: string | null
  tabla: string
  registro_id: string | null
  accion: string
  datos_antes: Record<string, unknown> | null
  datos_despues: Record<string, unknown> | null
  motivo: string | null
}

export interface FiltroHistorial {
  desde: string
  hasta: string
  usuarioId: string
  tiendaId: string
  tablas: string[] | null
}

export const TAMANO_PAGINA = 30

/** Historial de movimientos (RF-38): solo el administrador. Se pide de a páginas, de lo más nuevo a lo más viejo. */
export async function consultarHistorial(f: FiltroHistorial, antesDe: number | null): Promise<RegistroHistorial[]> {
  const filas = exigir(
    await cliente().rpc('consultar_historial', {
      p_desde: f.desde,
      p_hasta: f.hasta,
      p_usuario_id: f.usuarioId || null,
      p_tienda_id: f.tiendaId || null,
      p_tablas: f.tablas,
      p_antes_de: antesDe,
      p_limite: TAMANO_PAGINA,
    }),
  ) as RegistroHistorial[]
  return filas.map((r) => ({ ...r, id: Number(r.id) }))
}

export interface EstadoAccesos {
  ultimo_inicio_auth: string | null
  ultimo_registrado: string | null
}

export async function estadoRegistroAccesos(): Promise<EstadoAccesos> {
  const filas = exigir(await cliente().rpc('estado_registro_accesos')) as EstadoAccesos[]
  return filas[0] ?? { ultimo_inicio_auth: null, ultimo_registrado: null }
}

/**
 * Si el gancho de Supabase Auth está activo, el último acceso registrado es igual o posterior al último
 * inicio de sesión que conoce Supabase Auth (con un margen de un minuto por los relojes).
 */
export function registroActivo(e: EstadoAccesos): boolean | null {
  if (!e.ultimo_inicio_auth) return null
  if (!e.ultimo_registrado) return false
  return new Date(e.ultimo_registrado).getTime() >= new Date(e.ultimo_inicio_auth).getTime() - 60_000
}

export interface RespaldoNocturno {
  id: number
  fecha_hora: string
  tipo: string
  archivo: string | null
  bytes: number | null
}

export async function ultimosRespaldos(): Promise<RespaldoNocturno[]> {
  const filas = exigir(
    await cliente()
      .from('registro_respaldos')
      .select('id, fecha_hora, tipo, archivo, bytes')
      .order('fecha_hora', { ascending: false })
      .limit(5),
  ) as RespaldoNocturno[]
  return filas.map((r) => ({ ...r, bytes: r.bytes === null ? null : Number(r.bytes) }))
}

/** Exportación completa (solo administrador). Queda en el historial. */
export async function exportarDatos(): Promise<File> {
  const datos = exigir(await cliente().rpc('exportar_datos'))
  const fecha = new Date().toISOString().slice(0, 10)
  return new File([JSON.stringify(datos, null, 1)], `copia-datos-${fecha}.json`, { type: 'application/json' })
}
