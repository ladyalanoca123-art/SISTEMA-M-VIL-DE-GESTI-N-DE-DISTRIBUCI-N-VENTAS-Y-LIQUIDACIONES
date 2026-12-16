import { Link } from 'react-router'
import { EstadoVacio, Encabezado } from '../componentes/Encabezado'
import { IconoInicio } from '../componentes/iconos'

export function NoEncontrada() {
  return (
    <section>
      <Encabezado titulo="Página no encontrada" />
      <EstadoVacio icono={<IconoInicio className="size-7" />} titulo="No encontramos lo que buscas">
        <Link to="/" className="font-medium text-marino-700 underline-offset-4 hover:underline">
          Volver al inicio
        </Link>
      </EstadoVacio>
    </section>
  )
}
