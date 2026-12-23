import { Entrada, Tarjeta } from '../../componentes/ui'
import type { Periodo, TipoPeriodo } from './periodo'

const PERIODOS: { tipo: TipoPeriodo; nombre: string }[] = [
  { tipo: 'hoy', nombre: 'Hoy' },
  { tipo: 'mes', nombre: 'Este mes' },
  { tipo: 'mes_anterior', nombre: 'Mes anterior' },
  { tipo: 'personalizado', nombre: 'Elegir fechas' },
]

/** Filtro de período de los reportes y del historial. */
export function FiltroPeriodo({
  periodo,
  valido,
  alCambiar,
}: {
  periodo: Periodo
  valido: boolean
  alCambiar: (f: (p: Periodo) => Periodo) => void
}) {
  return (
    <Tarjeta>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Período">
        {PERIODOS.map((p) => (
          <button
            key={p.tipo}
            type="button"
            aria-pressed={periodo.tipo === p.tipo}
            onClick={() => alCambiar((x) => ({ ...x, tipo: p.tipo }))}
            className={`min-h-13 rounded-2xl px-3 py-2 text-base font-semibold ${periodo.tipo === p.tipo ? 'bg-marino-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50'}`}
          >
            {p.nombre}
          </button>
        ))}
      </div>
      {periodo.tipo === 'personalizado' && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Entrada
            etiqueta="Desde"
            type="date"
            value={periodo.desde}
            onChange={(e) => alCambiar((x) => ({ ...x, desde: e.target.value }))}
          />
          <Entrada
            etiqueta="Hasta (incluido)"
            type="date"
            value={periodo.hasta}
            onChange={(e) => alCambiar((x) => ({ ...x, hasta: e.target.value }))}
          />
        </div>
      )}
      {!valido && <p className="mt-2 text-sm text-red-700">La fecha final debe ser igual o posterior a la inicial.</p>}
    </Tarjeta>
  )
}
