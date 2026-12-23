import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useParams } from 'react-router'
import { z } from 'zod'
import { useAuth } from '../../auth/contexto'
import { esAdministrador } from '../../auth/tipos'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, Casilla, Entrada, EstadoConsulta, Insignia, Selector, Tarjeta, Volver } from '../../componentes/ui'
import { actualizarProducto, cambiarPrecio, obtenerProducto, precioEnFecha, type DatosProducto } from '../../datos/catalogos'
import { claves, useMoneda, usePrecios, useProveedores } from '../../datos/consultas'
import type { Producto } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { formatoFecha, formatoImporte } from '../../lib/formato'
import { importe, textoOpcional } from './campos'

export function DetalleProducto() {
  const { id = '' } = useParams()
  const { usuario } = useAuth()
  const admin = esAdministrador(usuario)
  const producto = useQuery({ queryKey: ['producto', id], queryFn: () => obtenerProducto(id) })
  const [editando, setEditando] = useState(false)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion/productos" texto="Productos" />
      <EstadoConsulta cargando={producto.isLoading} error={producto.error}>
        {producto.data && (
          <>
            <div className="flex items-start justify-between gap-2">
              <Encabezado titulo={producto.data.nombre}>
                {producto.data.codigo} · {producto.data.unidad}
              </Encabezado>
              {!producto.data.activo && <Insignia tono="gris">Inactivo</Insignia>}
            </div>
            {editando ? (
              <EditarProducto producto={producto.data} alTerminar={() => setEditando(false)} />
            ) : (
              <Tarjeta
                titulo="Datos"
                acciones={
                  admin && (
                    <Boton variante="secundario" onClick={() => setEditando(true)}>
                      Editar
                    </Boton>
                  )
                }
              >
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-slate-500">Código</dt>
                  <dd>{producto.data.codigo}</dd>
                  <dt className="text-slate-500">Código de barras</dt>
                  <dd>{producto.data.codigo_barras ?? '—'}</dd>
                  <dt className="text-slate-500">Unidad</dt>
                  <dd>{producto.data.unidad}</dd>
                  <dt className="text-slate-500">Categoría</dt>
                  <dd>{producto.data.categoria ?? '—'}</dd>
                </dl>
              </Tarjeta>
            )}
            <Precios productoId={id} admin={admin} />
          </>
        )}
      </EstadoConsulta>
    </section>
  )
}

const esquemaProducto = z.object({
  proveedor_id: z.string().min(1),
  codigo: z.string().trim().min(1, { error: 'Escribe el código.' }),
  codigo_barras: textoOpcional,
  nombre: z.string().trim().min(1, { error: 'Escribe la descripción.' }),
  unidad: z
    .string()
    .trim()
    .min(1, { error: 'Escribe la unidad.' })
    .transform((v) => v.toUpperCase()),
  categoria: textoOpcional,
  activo: z.boolean(),
})

function EditarProducto({ producto, alTerminar }: { producto: Producto; alTerminar: () => void }) {
  const proveedores = useProveedores()
  const activos = (proveedores.data ?? []).filter((p) => p.activo || p.id === producto.proveedor_id)
  const guardar = useGuardar(
    (d: DatosProducto) => actualizarProducto(producto.id, d),
    [claves.productos, ['producto', producto.id]],
    'Producto guardado exitosamente',
  )
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof esquemaProducto>, unknown, DatosProducto>({
    resolver: zodResolver(esquemaProducto),
    defaultValues: {
      proveedor_id: producto.proveedor_id,
      codigo: producto.codigo,
      codigo_barras: producto.codigo_barras ?? '',
      nombre: producto.nombre,
      unidad: producto.unidad,
      categoria: producto.categoria ?? '',
      activo: producto.activo,
    },
  })

  return (
    <Tarjeta titulo="Editar datos">
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (d) => {
          await guardar.mutateAsync(d).then(alTerminar, () => {})
        })}
      >
        {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
        {activos.length > 1 && (
          <Selector etiqueta="Proveedor" {...register('proveedor_id')}>
            {activos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </Selector>
        )}
        <Entrada etiqueta="Código" error={errors.codigo?.message} {...register('codigo')} />
        <Entrada etiqueta="Descripción" error={errors.nombre?.message} {...register('nombre')} />
        <Entrada etiqueta="Unidad" error={errors.unidad?.message} {...register('unidad')} />
        <Entrada etiqueta="Código de barras (opcional)" {...register('codigo_barras')} />
        <Entrada etiqueta="Categoría (opcional)" {...register('categoria')} />
        <Casilla etiqueta="Producto activo" ayuda="Un producto inactivo no se borra y conserva su historial." {...register('activo')} />
        <p className="text-xs text-slate-500">El precio se cambia abajo, en “Cambiar precio”, para conservar el historial.</p>
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="guardar" className="flex-1" disabled={!guardar.puedeGuardar}>
            Guardar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}

const esquemaPrecio = z.object({
  precio_venta: importe(true),
  costo_empresa: importe(false),
  vigente_desde: z.string(),
  motivo: z.string().trim().min(1, { error: 'Escribe el motivo del cambio.' }),
})

/** Una fecha de hoy o vacía rige desde ahora; una fecha futura, desde el inicio de ese día. */
function inicioDeVigencia(fecha: string): string | null {
  const hoy = new Date().toLocaleDateString('en-CA')
  if (!fecha || fecha === hoy) return null
  return new Date(`${fecha}T00:00:00`).toISOString()
}

function Precios({ productoId, admin }: { productoId: string; admin: boolean }) {
  const moneda = useMoneda()
  const precios = usePrecios(productoId)
  const [cambiando, setCambiando] = useState(false)
  const actual = precioEnFecha(precios.data ?? [])
  const guardar = useGuardar(cambiarPrecio, [claves.productos, ['precios', productoId]], 'Precio guardado exitosamente')
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof esquemaPrecio>, unknown, z.output<typeof esquemaPrecio>>({
    resolver: zodResolver(esquemaPrecio),
    defaultValues: { precio_venta: '', costo_empresa: '', vigente_desde: '', motivo: '' },
  })

  return (
    <Tarjeta titulo="Precio" acciones={<span className="text-xl font-semibold text-slate-900">{formatoImporte(actual, moneda)}</span>}>
      {admin && !cambiando && (
        <Boton variante="secundario" className="mb-3 w-full" onClick={() => setCambiando(true)}>
          Cambiar precio
        </Boton>
      )}
      {admin && cambiando && (
        <form
          noValidate
          className="mb-4 flex flex-col gap-3"
          onSubmit={handleSubmit(async (d) => {
            await guardar
              .mutateAsync({
                producto_id: productoId,
                precio_venta: d.precio_venta as number,
                costo_empresa: d.costo_empresa,
                vigente_desde: inicioDeVigencia(d.vigente_desde),
                motivo: d.motivo,
              })
              .then(
                () => {
                  reset()
                  setCambiando(false)
                },
                () => {},
              )
          })}
        >
          {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
          <Entrada
            etiqueta="Nuevo precio de venta"
            inputMode="decimal"
            error={errors.precio_venta?.message}
            {...register('precio_venta')}
          />
          <Entrada
            etiqueta="Nuevo costo (opcional)"
            inputMode="decimal"
            error={errors.costo_empresa?.message}
            {...register('costo_empresa')}
          />
          <Entrada
            etiqueta="Rige desde (opcional)"
            type="date"
            ayuda="Si lo dejas vacío, rige desde ahora. No se aceptan fechas pasadas."
            {...register('vigente_desde')}
          />
          <AreaTexto etiqueta="Motivo" error={errors.motivo?.message} {...register('motivo')} />
          <div className="flex gap-2">
            <Boton variante="secundario" className="flex-1" onClick={() => setCambiando(false)}>
              Cancelar
            </Boton>
            <Boton type="submit" variante="guardar" className="flex-1" disabled={!guardar.puedeGuardar}>
              Guardar precio
            </Boton>
          </div>
        </form>
      )}
      <h3 className="mb-2 text-sm font-semibold text-slate-700">Historial</h3>
      <EstadoConsulta cargando={precios.isLoading} error={precios.error}>
        <ul className="divide-y divide-slate-100 text-sm" aria-label="Historial de precios">
          {(precios.data ?? []).map((p) => (
            <li key={p.id} className="flex justify-between gap-2 py-2">
              <span>
                <span className="block">
                  {formatoFecha(p.vigente_desde)} → {p.vigente_hasta ? formatoFecha(p.vigente_hasta) : 'sin fecha de fin'}
                </span>
                {p.motivo && <span className="block text-xs text-slate-500">{p.motivo}</span>}
              </span>
              <span className="text-right">
                <span className="block font-medium">{formatoImporte(Number(p.precio_venta), moneda)}</span>
                {admin && p.costo_empresa !== undefined && (
                  <span className="block text-xs text-slate-500">
                    Costo: {formatoImporte(p.costo_empresa === null ? null : Number(p.costo_empresa), moneda)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      </EstadoConsulta>
    </Tarjeta>
  )
}
