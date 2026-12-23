import { useState } from 'react'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Casilla, Entrada, EstadoConsulta, Tarjeta, Volver } from '../../componentes/ui'
import { claves, useConsignacionActiva, useDevolucionesActivas, useMaxPagos } from '../../datos/consultas'
import { activarConsignacion } from '../../datos/catalogos'
import { activarDevoluciones, guardarMaxPagos } from '../../datos/pagos'
import { useGuardar } from '../../datos/useGuardar'

/** Parámetros comerciales que define el administrador. Ninguno se fija en el código. */
export function Parametros() {
  const { data, isLoading, error } = useMaxPagos()
  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <Encabezado titulo="Parámetros comerciales" />
      <Tarjeta titulo="Pagos por venta al crédito">
        <EstadoConsulta cargando={isLoading} error={error}>
          {!isLoading && <FormularioMaxPagos inicial={data ?? null} />}
        </EstadoConsulta>
      </Tarjeta>
      <Tarjeta titulo="Devoluciones">
        <InterruptorDevoluciones />
      </Tarjeta>
      <Tarjeta titulo="Forma de pago de las tiendas">
        <InterruptorConsignacion />
      </Tarjeta>
      <p className="text-sm text-slate-500">La forma de liquidar con cada proveedor se define en Proveedores.</p>
    </section>
  )
}

function FormularioMaxPagos({ inicial }: { inicial: number | null }) {
  const [sinLimite, setSinLimite] = useState(inicial === null)
  const [valor, setValor] = useState(inicial === null ? '' : String(inicial))
  const [guardado, setGuardado] = useState(false)
  const guardar = useGuardar(guardarMaxPagos, [claves.maxPagos])
  const numero = Number(valor)
  const valido = sinLimite || (Number.isInteger(numero) && numero >= 1 && numero <= 99)

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        guardar.mutateAsync(sinLimite ? null : numero).then(
          () => setGuardado(true),
          () => {},
        )
      }}
    >
      <p className="text-sm text-slate-600">
        Cuántos pagos como máximo se pueden registrar para una misma venta al crédito. Los pagos anulados no cuentan.
      </p>
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {guardado && <Mensaje tipo="exito">Guardado.</Mensaje>}
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={sinLimite}
          onChange={(e) => {
            setGuardado(false)
            setSinLimite(e.target.checked)
          }}
        />
        Sin límite de pagos
      </label>
      {!sinLimite && (
        <Entrada
          etiqueta="Máximo de pagos por venta"
          ayuda="Un número entero de 1 a 99."
          inputMode="numeric"
          value={valor}
          onChange={(e) => {
            setGuardado(false)
            setValor(e.target.value.replace(/\D/g, ''))
          }}
        />
      )}
      <Boton type="submit" disabled={!guardar.puedeGuardar || !valido}>
        Guardar
      </Boton>
    </form>
  )
}

/** Devoluciones opcionales (D-08): si el negocio no acepta devoluciones, se ocultan en toda la app. */
function InterruptorDevoluciones() {
  const activas = useDevolucionesActivas()
  const guardar = useGuardar(activarDevoluciones, [claves.devolucionesActivas])
  return (
    <div className="flex flex-col gap-2">
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      <Casilla
        etiqueta="El negocio acepta devoluciones de las tiendas"
        ayuda="Si se desactiva, no se pueden registrar devoluciones nuevas. Las ya registradas se siguen viendo en el historial."
        checked={activas}
        disabled={!guardar.puedeGuardar}
        onChange={(e) => guardar.mutate(e.target.checked)}
      />
    </div>
  )
}

/** Consignación opcional (D-01): apagada, las tiendas pagan cada entrega y no se pregunta nada al crearlas. */
function InterruptorConsignacion() {
  const activa = useConsignacionActiva()
  const guardar = useGuardar(activarConsignacion, [claves.consignacionActiva])
  return (
    <div className="flex flex-col gap-2">
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      <p className="text-sm text-slate-600">En cada entrega se elige si la tienda paga al contado o al crédito.</p>
      <Casilla
        etiqueta="Algunas tiendas pagan solo lo que venden"
        ayuda="Si se activa, al crear o editar una tienda se puede elegir esa forma de pago. Las tiendas ya registradas no cambian."
        checked={activa}
        disabled={!guardar.puedeGuardar}
        onChange={(e) => guardar.mutate(e.target.checked)}
      />
    </div>
  )
}
