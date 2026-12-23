import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useParams } from 'react-router'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, EstadoConsulta, ListaVacia, Tarjeta, Volver } from '../../componentes/ui'
import { leerDatosNegocio } from '../../datos/catalogos'
import { useMoneda, useTiendas } from '../../datos/consultas'
import { textoCelda } from '../../lib/exportar'
import { colorMonto, type TonoMonto } from '../../lib/montos'
import { soloTiendas, totales, type Columna, type Reporte } from '../../lib/reporte'
import { REPORTES } from './definiciones'
import { FiltroPeriodo } from './FiltroPeriodo'
import { FiltroTiendas } from './FiltroTiendas'
import { aTexto, limites, type Periodo } from './periodo'
import { usePermisoReporte } from './permisos'

export function PaginaReporte() {
  const { tipo = '' } = useParams()
  const permitido = usePermisoReporte()
  const def = REPORTES.find((r) => r.tipo === tipo)
  const [periodo, setPeriodo] = useState<Periodo>(() => {
    const hoy = aTexto(new Date())
    return { tipo: 'mes', desde: hoy, hasta: hoy }
  })
  const [elegidas, setElegidas] = useState<string[]>([])
  const rango = def?.usaPeriodo ? limites(periodo) : { desde: '', hasta: '', texto: '' }
  const consulta = useQuery({
    queryKey: ['reportes', tipo, rango?.desde, rango?.hasta],
    queryFn: () => def!.cargar(rango!.desde, rango!.hasta, rango!.texto),
    enabled: Boolean(def && rango && permitido(def.permiso)),
  })

  if (!def) return <Navigate to="/reportes" replace />
  if (!permitido(def.permiso)) return <Navigate to="/sin-permiso" replace />

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/reportes" texto="Reportes" />
      <Encabezado titulo={def.titulo}>{def.descripcion}</Encabezado>
      {def.usaPeriodo && <FiltroPeriodo periodo={periodo} valido={Boolean(rango)} alCambiar={setPeriodo} />}
      {def.eligeTiendas && <FiltroTiendas elegidas={elegidas} alCambiar={setElegidas} />}
      <EstadoConsulta cargando={consulta.isLoading} error={consulta.error}>
        {consulta.data &&
          (def.eligeTiendas ? <TablaPorTiendas r={consulta.data} elegidas={elegidas} /> : <TablaReporte r={consulta.data} />)}
      </EstadoConsulta>
    </section>
  )
}

function TablaPorTiendas({ r, elegidas }: { r: Reporte; elegidas: string[] }) {
  const { data } = useTiendas()
  return <TablaReporte r={soloTiendas(r, elegidas, data ?? [])} />
}

function TablaReporte({ r }: { r: Reporte }) {
  const moneda = useMoneda()
  const t = totales(r)
  const color = (c: Columna, valor: unknown, tonoFila?: unknown) =>
    c.tipo === 'importe' ? colorMonto(c.tono ?? (tonoFila as TonoMonto | undefined), valor as number | null) : ''
  const derecha = (tipo: string) => tipo !== 'texto' && tipo !== 'fecha'
  return (
    <>
      <Tarjeta titulo={r.subtitulo}>
        {r.filas.length === 0 ? (
          <ListaVacia>Sin datos en este período.</ListaVacia>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full text-sm" aria-label={r.titulo}>
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  {r.columnas.map((c) => (
                    <th key={c.clave} className={`py-1 pr-3 font-medium whitespace-nowrap ${derecha(c.tipo) ? 'text-right' : ''}`}>
                      {c.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {r.filas.map((f, i) => (
                  <tr key={i}>
                    {r.columnas.map((c, j) => (
                      <td
                        key={c.clave}
                        className={`py-2 pr-3 ${derecha(c.tipo) ? 'text-right whitespace-nowrap' : ''} ${j === 0 ? 'font-medium text-marino-900' : color(c, f[c.clave], f.tono)}`}
                      >
                        {textoCelda(c, (f[c.clave] ?? null) as string | number | null, moneda)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {t && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300 font-semibold">
                    {r.columnas.map((c, j) => (
                      <td key={c.clave} className={`py-2 pr-3 ${derecha(c.tipo) ? 'text-right whitespace-nowrap' : ''} ${color(c, t[c.clave])}`}>
                        {j === 0 ? 'Total' : c.clave in t ? textoCelda(c, t[c.clave], moneda) : ''}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {(r.notas ?? []).map((n) => (
          <p key={n} className="mt-3 text-xs text-slate-500">
            {n}
          </p>
        ))}
      </Tarjeta>
      <Exportar r={r} />
    </>
  )
}

function Exportar({ r }: { r: Reporte }) {
  const [estado, setEstado] = useState<'listo' | 'generando' | 'error'>('listo')
  const exportar = async (formato: 'pdf' | 'excel') => {
    setEstado('generando')
    try {
      const [{ reporteEnPdf, reporteEnExcel }, { compartirODescargar }, negocio] = await Promise.all([
        import('../../lib/exportar'),
        import('../../lib/pdfDistribucion'),
        leerDatosNegocio(),
      ])
      await compartirODescargar(formato === 'pdf' ? await reporteEnPdf(r, negocio) : await reporteEnExcel(r))
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <Boton variante="secundario" className="flex-1" disabled={estado === 'generando'} onClick={() => exportar('pdf')}>
          Exportar PDF
        </Boton>
        <Boton variante="secundario" className="flex-1" disabled={estado === 'generando'} onClick={() => exportar('excel')}>
          Exportar Excel
        </Boton>
      </div>
      {estado === 'error' && <Mensaje tipo="error">No se pudo generar el archivo.</Mensaje>}
    </div>
  )
}
