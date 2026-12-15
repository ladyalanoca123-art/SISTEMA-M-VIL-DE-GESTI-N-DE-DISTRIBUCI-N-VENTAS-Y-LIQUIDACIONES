import { Link } from 'react-router'
import { Encabezado } from '../componentes/Encabezado'

export function SinPermiso() {
  return (
    <section>
      <Encabezado titulo="Sin permiso">Esta pantalla es solo para el administrador.</Encabezado>
      <Link to="/" className="text-teal-700 underline">
        Volver al inicio
      </Link>
    </section>
  )
}
