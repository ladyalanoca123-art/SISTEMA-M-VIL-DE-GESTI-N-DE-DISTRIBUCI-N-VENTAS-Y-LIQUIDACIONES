import { cliente, exigir } from './cliente'

/** Totales de hoy para Inicio. null = el dato no se pudo leer (por ejemplo, sin permiso). */
export interface ResumenDelDia {
  ventasDelDia: number | null
  pagosDelDia: number | null
  tiendas: number | null
}

const sumar = (filas: { valor: number | string }[]) => Math.round(filas.reduce((s, f) => s + Number(f.valor) * 100, 0)) / 100

/** Solo lectura: no cambia nada en la base de datos. */
export async function resumenDelDia(): Promise<ResumenDelDia> {
  const inicio = new Date()
  inicio.setHours(0, 0, 0, 0)
  const desde = inicio.toISOString()

  const [ventas, pagos, tiendas] = await Promise.allSettled([
    (async () =>
      sumar(
        exigir(
          await cliente().from('ventas').select('valor:total').eq('estado', 'confirmada').gte('creado_en', desde),
        ) as { valor: number }[],
      ))(),
    (async () =>
      sumar(
        exigir(await cliente().from('cobros').select('valor:monto').eq('estado', 'confirmado').gte('fecha', desde)) as {
          valor: number
        }[],
      ))(),
    (async () => {
      const { count, error } = await cliente().from('tiendas').select('id', { count: 'exact', head: true }).eq('activo', true)
      if (error) throw error
      return count ?? 0
    })(),
  ])

  const valor = <T>(r: PromiseSettledResult<T>) => (r.status === 'fulfilled' ? r.value : null)
  return { ventasDelDia: valor(ventas), pagosDelDia: valor(pagos), tiendas: valor(tiendas) }
}
