import { useState } from 'react'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Entrada, EstadoConsulta, Tarjeta, Volver } from '../../componentes/ui'
import { claves, useMaxPagos } from '../../datos/consultas'
import { guardarMaxPagos } from '../../datos/pagos'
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
      <p className="text-sm text-slate-500">Otros parámetros (comisiones y liquidaciones) se agregan en la Capa 7.</p>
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
