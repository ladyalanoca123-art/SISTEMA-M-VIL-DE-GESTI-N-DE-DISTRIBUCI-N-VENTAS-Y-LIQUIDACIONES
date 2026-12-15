import { Link } from 'react-router'
import { Encabezado } from '../componentes/Encabezado'

export function NoEncontrada() {
  return (
    <section>
      <Encabezado titulo="Página no encontrada" />
      <Link to="/" className="text-teal-700 underline">
        Volver al inicio
      </Link>
    </section>
  )
}
