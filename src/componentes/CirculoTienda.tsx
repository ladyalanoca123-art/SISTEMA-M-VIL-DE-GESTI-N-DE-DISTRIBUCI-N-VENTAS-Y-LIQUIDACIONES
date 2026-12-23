import { colorDeTienda, inicialDe } from './inicialTienda'

/** Círculo con la inicial de la tienda. Es un adorno: el nombre siempre va escrito al lado. */
export function CirculoTienda({ id, nombre, grande = false }: { id: string; nombre: string; grande?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: colorDeTienda(id) }}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${grande ? 'size-14 text-2xl' : 'size-11 text-lg'}`}
    >
      {inicialDe(nombre)}
    </span>
  )
}
