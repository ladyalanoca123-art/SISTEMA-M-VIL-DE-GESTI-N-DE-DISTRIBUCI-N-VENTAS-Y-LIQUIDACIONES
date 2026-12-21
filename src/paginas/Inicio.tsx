import { useAuth } from '../auth/contexto'
import { Encabezado } from '../componentes/Encabezado'
import { PanelInicio } from './inicio/PanelInicio'

export function Inicio() {
  const { usuario } = useAuth()
  return (
    <section>
      <Encabezado titulo={`Hola, ${usuario?.nombre ?? ''}`}>{usuario?.rol === 'administrador' ? 'Administrador' : 'Operador'}</Encabezado>
      <PanelInicio />
    </section>
  )
}
