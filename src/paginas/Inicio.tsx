import { useAuth } from '../auth/contexto'
import { Encabezado } from '../componentes/Encabezado'

export function Inicio() {
  const { usuario } = useAuth()
  return (
    <section>
      <Encabezado titulo={`Hola, ${usuario?.nombre ?? ''}`}>
        {usuario?.rol === 'administrador' ? 'Administrador' : 'Operador'}
      </Encabezado>
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-slate-500">
        Aquí aparecerán los indicadores del día y del mes, las alertas y los accesos rápidos (Capa 8).
      </div>
    </section>
  )
}
