import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Casilla, Entrada, EstadoConsulta, Insignia, ListaVacia, Tarjeta, Volver } from '../../componentes/ui'
import { guardarProveedor, type DatosProveedor } from '../../datos/catalogos'
import { claves, useProveedores } from '../../datos/consultas'
import type { Proveedor } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'
import { LiquidacionProveedor } from './LiquidacionProveedor'

const opcional = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
const esquema = z.object({
  nombre: z.string().trim().min(1, { error: 'Escribe el nombre.' }),
  identificacion_fiscal: opcional,
  contacto: opcional,
  telefono: opcional,
  activo: z.boolean(),
})

export function Proveedores() {
  const { data, isLoading, error } = useProveedores()
  const [editando, setEditando] = useState<Proveedor | 'nuevo' | null>(null)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <div className="flex items-center justify-between">
        <Encabezado titulo="Proveedores" />
        {!editando && <Boton onClick={() => setEditando('nuevo')}>+ Nuevo</Boton>}
      </div>
      <p className="text-sm text-slate-500">Empresas que te entregan los productos. Si trabajas con una sola, registra solo esa.</p>
      {editando && <FormularioProveedor proveedor={editando === 'nuevo' ? undefined : editando} alTerminar={() => setEditando(null)} />}
      {editando && editando !== 'nuevo' && <LiquidacionProveedor proveedorId={editando.id} />}
      <EstadoConsulta cargando={isLoading} error={error}>
        {(data ?? []).length === 0 ? (
          <ListaVacia>Todavía no hay proveedores.</ListaVacia>
        ) : (
          <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de proveedores">
            {(data ?? []).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setEditando(p)}
                  className="flex w-full items-center justify-between px-4 py-4 text-left hover:bg-slate-50"
                >
                  <span>
                    <span className="block font-medium">{p.nombre}</span>
                    <span className="block text-sm text-slate-500">{[p.contacto, p.telefono].filter(Boolean).join(' · ')}</span>
                  </span>
                  {!p.activo && <Insignia tono="gris">Inactivo</Insignia>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </EstadoConsulta>
    </section>
  )
}

function FormularioProveedor({ proveedor, alTerminar }: { proveedor?: Proveedor; alTerminar: () => void }) {
  const guardar = useGuardar(
    (d: DatosProveedor) => guardarProveedor(d, proveedor?.id),
    [claves.proveedores],
    'Proveedor guardado exitosamente',
  )
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof esquema>, unknown, DatosProveedor>({
    resolver: zodResolver(esquema),
    defaultValues: {
      nombre: proveedor?.nombre ?? '',
      identificacion_fiscal: proveedor?.identificacion_fiscal ?? '',
      contacto: proveedor?.contacto ?? '',
      telefono: proveedor?.telefono ?? '',
      activo: proveedor?.activo ?? true,
    },
  })

  return (
    <Tarjeta titulo={proveedor ? 'Editar proveedor' : 'Nuevo proveedor'}>
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(async (d) => guardar.mutateAsync(d).then(alTerminar, () => {}))}
      >
        {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
        <Entrada etiqueta="Nombre" error={errors.nombre?.message} {...register('nombre')} />
        <Entrada etiqueta="Identificación fiscal (opcional)" {...register('identificacion_fiscal')} />
        <Entrada etiqueta="Contacto (opcional)" {...register('contacto')} />
        <Entrada etiqueta="Teléfono (opcional)" type="tel" {...register('telefono')} />
        {proveedor && <Casilla etiqueta="Proveedor activo" {...register('activo')} />}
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
