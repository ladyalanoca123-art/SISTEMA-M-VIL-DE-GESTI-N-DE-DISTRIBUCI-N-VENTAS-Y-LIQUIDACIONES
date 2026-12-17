const numero = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Importe con 2 decimales y, si el negocio lo definió, su símbolo de moneda. */
export function formatoImporte(valor: number | null | undefined, moneda = ''): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—'
  const texto = numero.format(valor)
  return moneda ? `${moneda} ${texto}` : texto
}

const cantidad = new Intl.NumberFormat('es', { maximumFractionDigits: 3 })

/** Cantidad sin decimales innecesarios (3, 2,5, 0,125). */
export function formatoCantidad(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—'
  return cantidad.format(valor)
}

/** Subtotal de una línea redondeado a 2 decimales, igual que la base de datos. */
export function subtotal(cant: number, precio: number): number {
  return Math.round(Math.round(cant * precio * 1e6) / 1e4) / 100
}

/** Número legible de documento, por ejemplo DIS-000123. */
export function numeroDocumento(prefijo: string, numero: number): string {
  return `${prefijo}-${String(numero).padStart(6, '0')}`
}

export function formatoFecha(iso: string | null | undefined): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

/** Convierte lo que escribe el usuario ("7,29" o "7.29") en número. */
export function leerImporte(texto: string): number {
  const limpio = texto.trim().replace(/\s/g, '').replace(',', '.')
  return limpio === '' ? Number.NaN : Number(limpio)
}

/** Texto sin tildes y en minúsculas, para buscar sin importar cómo se escribió. */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** true si todas las palabras buscadas aparecen en alguno de los campos. */
export function coincide(busqueda: string, campos: (string | null | undefined)[]): boolean {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
  if (palabras.length === 0) return true
  const texto = campos.map(normalizar).join(' ')
  return palabras.every((p) => texto.includes(p))
}

const bolivianos = new Intl.NumberFormat('es-BO', { style: 'currency', currency: 'BOB' })
const fechaLarga = new Intl.DateTimeFormat('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** 1234.5 → "Bs 1.234,50" */
export function formatoBs(importe: number): string {
  return bolivianos.format(importe).replace(/\s/g, ' ')
}

/** Fecha → "Miércoles, 16 de diciembre de 2026" */
export function formatoFechaLarga(fecha: Date): string {
  const texto = fechaLarga.format(fecha)
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}
