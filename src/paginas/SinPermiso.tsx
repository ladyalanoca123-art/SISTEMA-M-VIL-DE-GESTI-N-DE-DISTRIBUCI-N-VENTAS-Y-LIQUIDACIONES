import { Link } from 'react-router'
import { EstadoVacio, Encabezado } from '../componentes/Encabezado'
import { IconoCandado } from '../componentes/iconos'

export function SinPermiso() {
  return (
    <section>
      <Encabezado titulo="Sin permiso">Esta pantalla es solo para el administrador.</Encabezado>
      <EstadoVacio icono={<IconoCandado className="size-7" />} titulo="No tienes acceso a esta pantalla">
        <Link to="/" className="font-medium text-marino-700 underline-offset-4 hover:underline">
          Volver al inicio
        </Link>
      </EstadoVacio>
    </section>
  )
}
