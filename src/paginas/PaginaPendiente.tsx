import { Encabezado } from '../componentes/Encabezado'

export function PaginaPendiente({ titulo, capa }: { titulo: string; capa: string }) {
  return (
    <section>
      <Encabezado titulo={titulo} />
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
        Esta pantalla se completa en la Capa {capa}.
      </div>
    </section>
  )
}
