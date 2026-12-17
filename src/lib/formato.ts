const numero = new Intl.NumberFormat('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Importe con 2 decimales y, si el negocio lo definió, su símbolo de moneda. */
export function formatoImporte(valor: number | null | undefined, moneda = ''): string {
  if (valor === null || valor === undefined || Number.isNaN(valor)) return '—'
  const texto = numero.format(valor)
  return moneda ? `${moneda} ${texto}` : texto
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
