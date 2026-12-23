import { zodResolver } from '@hookform/resolvers/zod'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router'
import { z } from 'zod'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, Casilla, Entrada, EstadoConsulta, Selector, Volver } from '../../componentes/ui'
import { guardarTienda, type DatosTienda } from '../../datos/catalogos'
import { claves, useConsignacionActiva, useMercaderiaEnPoder, useTienda } from '../../datos/consultas'
import { useGuardar } from '../../datos/useGuardar'

const opcional = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))

const esquema = z.object({
  nombre: z.string().trim().min(1, { error: 'Escribe cómo conoces a esta tienda.' }),
  responsable: opcional,
  telefono: opcional,
  direccion: opcional,
  zona: opcional,
  notas: opcional,
  activo: z.boolean(),
  modalidad: z.enum(['consignacion', 'firme'], { error: 'Elige cómo paga esta tienda.' }),
})
type Entrada_ = z.input<typeof esquema>

export function NuevaTienda() {
  return <Formulario />
}

export function EditarTienda() {
  const { id = '' } = useParams()
  const { data, isLoading, error } = useTienda(id)
  return (
    <EstadoConsulta cargando={isLoading} error={error}>
      {data && <Formulario id={id} inicial={data} />}
    </EstadoConsulta>
  )
}

function Formulario({ id, inicial }: { id?: string; inicial?: DatosTienda }) {
  const navegar = useNavigate()
  const guardar = useGuardar((d: DatosTienda) => guardarTienda(d, id), [claves.tiendas])
  // La forma de pago solo se pregunta si está activada, o para poder cambiar una tienda que ya paga solo lo que vende.
  const consignacionActiva = useConsignacionActiva()
  const eraConsignacion = inicial?.modalidad === 'consignacion'
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<Entrada_, unknown, DatosTienda>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre: inicial?.nombre ?? '',
      responsable: inicial?.responsable ?? '',
      telefono: inicial?.telefono ?? '',
      direccion: inicial?.direccion ?? '',
      zona: inicial?.zona ?? '',
      notas: inicial?.notas ?? '',
      activo: inicial?.activo ?? true,
      modalidad: inicial?.modalidad ?? 'firme',
    },
  })
  const modalidad = useWatch({ control, name: 'modalidad' })

  const enviar = handleSubmit(async (datos) => {
    const nuevoId = await guardar.mutateAsync(datos).catch(() => null)
    if (nuevoId) navegar(`/tiendas/${nuevoId}`, { replace: true })
  })

  return (
    <section>
      <Volver to={id ? `/tiendas/${id}` : '/tiendas'} texto={id ? 'Ficha de la tienda' : 'Tiendas'} />
      <Encabezado titulo={id ? 'Editar tienda' : 'Nueva tienda'} />
      <form onSubmit={enviar} noValidate className="flex flex-col gap-4 rounded-xl bg-white p-4">
        {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
        <Entrada
          etiqueta="Nombre o apodo"
          ayuda="Como la conoces: nombre del local, de la persona o un apodo."
          error={errors.nombre?.message}
          {...register('nombre')}
        />
        {(consignacionActiva || eraConsignacion) && (
          <Selector
            etiqueta="¿Cómo paga esta tienda?"
            ayuda="Cambiarlo solo afecta las entregas futuras."
            error={errors.modalidad?.message}
            {...register('modalidad')}
          >
            <option value="firme">Paga cada entrega, al contado o al crédito</option>
            <option value="consignacion">Paga solo lo que vende</option>
          </Selector>
        )}
        {id && eraConsignacion && modalidad === 'firme' && <AvisoMercaderiaSinVender tiendaId={id} />}
        <Entrada etiqueta="Responsable (opcional)" {...register('responsable')} />
        <Entrada etiqueta="Teléfono (opcional)" type="tel" inputMode="tel" {...register('telefono')} />
        <Entrada etiqueta="Dirección (opcional)" {...register('direccion')} />
        <Entrada etiqueta="Zona (opcional)" {...register('zona')} />
        <AreaTexto etiqueta="Notas (opcional)" {...register('notas')} />
        {id && (
          <Casilla
            etiqueta="Tienda activa"
            ayuda="Una tienda inactiva no se borra: queda guardada con su historial."
            {...register('activo')}
          />
        )}
        <Boton type="submit" disabled={!guardar.puedeGuardar}>
          {guardar.isPending ? 'Guardando…' : 'Guardar'}
        </Boton>
      </form>
    </section>
  )
}

/** Al dejar la consignación ya no se registran ventas aparte: lo que la tienda tiene sin vender se anota antes. */
function AvisoMercaderiaSinVender({ tiendaId }: { tiendaId: string }) {
  const { data } = useMercaderiaEnPoder(tiendaId)
  if (!(data ?? []).some((m) => m.en_poder > 0)) return null
  return (
    <Mensaje tipo="aviso">
      Esta tienda todavía tiene mercadería sin vender. Antes de guardar este cambio, registra lo que ya vendió con el botón Vender de su
      ficha: después ya no se podrá.
    </Mensaje>
  )
}
