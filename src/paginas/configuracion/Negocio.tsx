import { useState } from 'react'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Entrada, EstadoConsulta, Insignia, Tarjeta, Volver } from '../../componentes/ui'
import { agregarACatalogo, cambiarEstadoCatalogo, guardarDatosNegocio, NEGOCIO_VACIO, type TablaCatalogo } from '../../datos/catalogos'
import { claves, useCatalogo, useDatosNegocio, useDevolucionesActivas } from '../../datos/consultas'
import type { DatosNegocio } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'

export function Negocio() {
  const conDevoluciones = useDevolucionesActivas()
  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <Encabezado titulo="Datos del negocio y catálogos" />
      <DatosDelNegocio />
      <Catalogo tabla="medios_pago" titulo="Medios de pago" ejemplo="Por ejemplo: Transferencia, QR" />
      {conDevoluciones && <Catalogo tabla="motivos_devolucion" titulo="Motivos de devolución" ejemplo="Por ejemplo: Producto dañado" />}
    </section>
  )
}

function DatosDelNegocio() {
  const { data, isLoading, error } = useDatosNegocio()
  return (
    <Tarjeta titulo="Datos del negocio">
      <EstadoConsulta cargando={isLoading} error={error}>
        <FormularioNegocio inicial={data ?? NEGOCIO_VACIO} />
      </EstadoConsulta>
    </Tarjeta>
  )
}

function FormularioNegocio({ inicial }: { inicial: DatosNegocio }) {
  const [datos, setDatos] = useState<DatosNegocio>(inicial)
  const [guardado, setGuardado] = useState(false)
  const guardar = useGuardar(guardarDatosNegocio, [claves.negocio])
  const campo = (k: keyof DatosNegocio, etiqueta: string, ayuda?: string) => (
    <Entrada
      etiqueta={etiqueta}
      ayuda={ayuda}
      value={datos[k]}
      onChange={(e) => {
        setGuardado(false)
        setDatos((d) => ({ ...d, [k]: e.target.value }))
      }}
    />
  )

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        guardar.mutateAsync(datos).then(
          () => setGuardado(true),
          () => {},
        )
      }}
    >
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {guardado && <Mensaje tipo="exito">Datos guardados.</Mensaje>}
      {campo('nombre', 'Nombre del negocio', 'Aparecerá en los comprobantes y reportes.')}
      {campo('identificacion_fiscal', 'Identificación fiscal (opcional)')}
      {campo('telefono', 'Teléfono (opcional)')}
      {campo('direccion', 'Dirección (opcional)')}
      {campo('moneda', 'Símbolo de moneda (opcional)', 'Por ejemplo: Bs, $, S/. Se muestra junto a los importes.')}
      <Boton type="submit" disabled={!guardar.puedeGuardar}>
        Guardar datos
      </Boton>
    </form>
  )
}

function Catalogo({ tabla, titulo, ejemplo }: { tabla: TablaCatalogo; titulo: string; ejemplo: string }) {
  const { data, isLoading, error } = useCatalogo(tabla)
  const [nombre, setNombre] = useState('')
  const agregar = useGuardar((n: string) => agregarACatalogo(tabla, n), [claves.catalogo(tabla)])
  const cambiar = useGuardar((v: { id: string; activo: boolean }) => cambiarEstadoCatalogo(tabla, v.id, v.activo), [claves.catalogo(tabla)])

  return (
    <Tarjeta titulo={titulo}>
      <EstadoConsulta cargando={isLoading} error={error}>
        {(agregar.mensajeError || cambiar.mensajeError) && <Mensaje tipo="error">{agregar.mensajeError ?? cambiar.mensajeError}</Mensaje>}
        <ul className="mb-3 divide-y divide-slate-100" aria-label={titulo}>
          {(data ?? []).map((e) => (
            <li key={e.id} className="flex items-center justify-between py-2">
              <span className={e.activo ? '' : 'text-slate-400 line-through'}>{e.nombre}</span>
              <span className="flex items-center gap-2">
                {!e.activo && <Insignia tono="gris">Inactivo</Insignia>}
                <button
                  type="button"
                  className="text-sm text-marino-700 underline disabled:opacity-50"
                  disabled={!cambiar.puedeGuardar}
                  onClick={() => cambiar.mutate({ id: e.id, activo: !e.activo })}
                >
                  {e.activo ? 'Desactivar' : 'Activar'}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <form
          className="flex items-end gap-2"
          onSubmit={(ev) => {
            ev.preventDefault()
            agregar.mutateAsync(nombre.trim()).then(
              () => setNombre(''),
              () => {},
            )
          }}
        >
          <div className="flex-1">
            <Entrada
              etiqueta={`Agregar a ${titulo.toLowerCase()}`}
              id={`nuevo-${tabla}`}
              placeholder={ejemplo}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
            />
          </div>
          <Boton type="submit" disabled={!agregar.puedeGuardar || nombre.trim() === ''}>
            Agregar
          </Boton>
        </form>
      </EstadoConsulta>
    </Tarjeta>
  )
}
