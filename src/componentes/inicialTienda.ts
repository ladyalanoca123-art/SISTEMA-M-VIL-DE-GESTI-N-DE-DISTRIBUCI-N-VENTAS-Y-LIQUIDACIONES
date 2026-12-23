/**
 * Colores de los círculos, legibles con letra blanca en modo claro y oscuro.
 * No hay verde, dorado ni rojo: esos ya significan cobrado, por cobrar y error.
 */
export const COLORES_TIENDA = ['#1d6fd1', '#7c3aed', '#c0266d', '#0b7285', '#a3472a', '#566380', '#4338ca', '#86563a']

/** Sale del identificador: la tienda conserva su color aunque cambie de nombre. Con muchas tiendas, algunos se repiten. */
export function colorDeTienda(id: string): string {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return COLORES_TIENDA[h % COLORES_TIENDA.length]
}

/** Primera letra o número del nombre, en mayúscula. */
export function inicialDe(nombre: string): string {
  return (nombre.match(/[\p{L}\p{N}]/u)?.[0] ?? '?').toUpperCase()
}
