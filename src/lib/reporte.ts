import type { TonoMonto } from './montos'

/** Modelo común de un reporte: lo usan la pantalla, el PDF y el Excel. */
export type TipoColumna = 'texto' | 'importe' | 'cantidad' | 'entero' | 'fecha'

export interface Columna {
  clave: string
  titulo: string
  tipo: TipoColumna
  /** Suma la columna en la fila de totales. */
  sumar?: boolean
  /** Color del monto en pantalla (el PDF y el Excel no llevan color). Una fila puede traer el suyo en `tono`. */
  tono?: TonoMonto
}

export type Valor = string | number | null

export interface Reporte {
  titulo: string
  /** Período u otra aclaración, por ejemplo "1 dic 2026 al 15 dic 2026". */
  subtitulo: string
  columnas: Columna[]
  filas: Record<string, unknown>[]
  /** Notas al pie (por ejemplo, qué no se pudo calcular y por qué). */
  notas?: string[]
}

/** Totales de las columnas marcadas con sumar, redondeados a centavos. null si ninguna se suma. */
export function totales(r: Reporte): Record<string, number> | null {
  const sumables = r.columnas.filter((c) => c.sumar)
  if (sumables.length === 0 || r.filas.length === 0) return null
  const t: Record<string, number> = {}
  for (const c of sumables) {
    const escala = c.tipo === 'cantidad' ? 1000 : 100
    t[c.clave] =
      Math.round(r.filas.reduce((s, f) => s + (typeof f[c.clave] === 'number' ? (f[c.clave] as number) * escala : 0), 0)) / escala
  }
  return t
}

/**
 * Deja solo las filas de las tiendas elegidas; el total, el PDF y el Excel salen de esas filas.
 * Sin ninguna elegida, el reporte queda igual (todas las tiendas).
 */
export function soloTiendas(r: Reporte, elegidas: string[], tiendas: { id: string; nombre: string }[]): Reporte {
  if (elegidas.length === 0) return r
  const filas = r.filas.filter((f) => elegidas.includes(f.tienda_id as string))
  const conFila = new Set(filas.map((f) => f.tienda_id))
  const sinDatos = tiendas.filter((t) => elegidas.includes(t.id) && !conFila.has(t.id)).map((t) => t.nombre)
  return {
    ...r,
    subtitulo: `${r.subtitulo} · ${elegidas.length === 1 ? '1 tienda elegida' : `${elegidas.length} tiendas elegidas`}`,
    filas,
    notas: [
      ...(r.notas ?? []),
      'El total suma solo las tiendas elegidas.',
      ...(sinDatos.length > 0 ? [`Elegidas sin datos en este período: ${sinDatos.join(', ')}.`] : []),
    ],
  }
}

/** Nombre de archivo sin acentos ni espacios. */
export function nombreArchivo(r: Reporte, extension: string): string {
  const base = `${r.titulo} ${r.subtitulo}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
  return `${base}.${extension}`
}
