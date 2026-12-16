/** Formatos para Bolivia: importes en bolivianos (Bs) y fechas en español. */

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
