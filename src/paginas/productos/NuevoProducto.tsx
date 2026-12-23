import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Entrada, EstadoConsulta, Selector, Volver } from '../../componentes/ui'
import { crearProducto, type NuevoProducto as Nuevo } from '../../datos/catalogos'
import { claves, useProductos, useProveedores } from '../../datos/consultas'
import { useGuardar } from '../../datos/useGuardar'
import { importe, textoOpcional } from './campos'

const esquema = z.object({
  proveedor_id: z.string().min(1, { error: 'Elige el proveedor.' }),
  codigo: z.string().trim().min(1, { error: 'Escribe el código.' }),
  codigo_barras: textoOpcional,
  nombre: z.string().trim().min(1, { error: 'Escribe la descripción.' }),
  unidad: z
    .string()
    .trim()
    .min(1, { error: 'Escribe la unidad.' })
    .transform((v) => v.toUpperCase()),
  categoria: textoOpcional,
  precio_venta: importe(true),
  costo_empresa: importe(false),
})
type Campos = z.input<typeof esquema>

export function NuevoProducto() {
  const navegar = useNavigate()
  const proveedores = useProveedores()
  const productos = useProductos()
  const activos = (proveedores.data ?? []).filter((p) => p.activo)
  const unidades = [...new Set((productos.data ?? []).map((p) => p.unidad))].sort()
  const guardar = useGuardar((p: Nuevo) => crearProducto(p), [claves.productos], 'Producto registrado exitosamente')
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<Campos, unknown, z.output<typeof esquema>>({
    resolver: zodResolver(esquema),
    defaultValues: {
      proveedor_id: '',
      codigo: '',
      codigo_barras: '',
      nombre: '',
      unidad: '',
      categoria: '',
      precio_venta: '',
      costo_empresa: '',
    },
  })

  // Con un solo proveedor activo no se muestra el selector (RF-42).
  const unico = activos.length === 1 ? activos[0].id : null
  useEffect(() => {
    if (unico) setValue('proveedor_id', unico)
  }, [unico, setValue])

  const enviar = handleSubmit(async (d) => {
    const id = await guardar.mutateAsync({ ...d, precio_venta: d.precio_venta as number, costo_empresa: d.costo_empresa }).catch(() => null)
    if (id) navegar(`/configuracion/productos/${id}`, { replace: true })
  })

  return (
    <section>
      <Volver to="/configuracion/productos" texto="Productos" />
      <Encabezado titulo="Nuevo producto" />
      <EstadoConsulta cargando={proveedores.isLoading} error={proveedores.error}>
        {activos.length === 0 ? (
          <Mensaje tipo="aviso">
            Primero registra el proveedor de tus productos en{' '}
            <Link className="underline" to="/configuracion/proveedores">
              Proveedores
            </Link>
            .
          </Mensaje>
        ) : (
          <form onSubmit={enviar} noValidate className="flex flex-col gap-4 rounded-xl bg-superficie p-4">
            {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
            {activos.length > 1 && (
              <Selector etiqueta="Proveedor" error={errors.proveedor_id?.message} {...register('proveedor_id')}>
                <option value="">Elige…</option>
                {activos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </Selector>
            )}
            <Entrada etiqueta="Código" autoCapitalize="characters" error={errors.codigo?.message} {...register('codigo')} />
            <Entrada etiqueta="Descripción" error={errors.nombre?.message} {...register('nombre')} />
            <Entrada
              etiqueta="Unidad"
              ayuda="Por ejemplo: PIEZA, BARRA, CAJA, KILO."
              list="unidades-existentes"
              autoCapitalize="characters"
              error={errors.unidad?.message}
              {...register('unidad')}
            />
            <datalist id="unidades-existentes">
              {unidades.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
            <Entrada etiqueta="Precio de venta" inputMode="decimal" error={errors.precio_venta?.message} {...register('precio_venta')} />
            <Entrada
              etiqueta="Costo para la empresa (opcional)"
              ayuda="Solo lo ve el administrador."
              inputMode="decimal"
              error={errors.costo_empresa?.message}
              {...register('costo_empresa')}
            />
            <Entrada etiqueta="Código de barras (opcional)" {...register('codigo_barras')} />
            <Entrada etiqueta="Categoría (opcional)" {...register('categoria')} />
            <Boton type="submit" variante="guardar" disabled={!guardar.puedeGuardar}>
              {guardar.isPending ? 'Guardando…' : 'Guardar producto'}
            </Boton>
          </form>
        )}
      </EstadoConsulta>
    </section>
  )
}
