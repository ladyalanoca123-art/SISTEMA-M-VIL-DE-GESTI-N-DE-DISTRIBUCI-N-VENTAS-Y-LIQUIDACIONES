import { useState } from 'react'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Entrada, EstadoConsulta, Selector, Tarjeta } from '../../componentes/ui'
import { claves, useConfigLiquidacion } from '../../datos/consultas'
import { configurarLiquidacion, type BaseLiquidacion, type ConfigLiquidacion, type TipoGanancia } from '../../datos/liquidaciones'
import { useGuardar } from '../../datos/useGuardar'
import { leerImporte } from '../../lib/formato'
import { AYUDA_BASE } from '../liquidaciones/textos'

/** Cómo se liquida con un proveedor (D-06) y cómo se calcula la ganancia (D-07). Sin valores por defecto. */
export function LiquidacionProveedor({ proveedorId }: { proveedorId: string }) {
  const { data, isLoading, error } = useConfigLiquidacion()
  const actual = data?.find((c) => c.id === proveedorId)
  return (
    <Tarjeta titulo="Liquidación con este proveedor">
      <EstadoConsulta cargando={isLoading} error={error}>
        {actual && <FormularioLiquidacion key={JSON.stringify(actual)} actual={actual} />}
      </EstadoConsulta>
    </Tarjeta>
  )
}

function FormularioLiquidacion({ actual }: { actual: ConfigLiquidacion }) {
  const [base, setBase] = useState<BaseLiquidacion | ''>(actual.base_liquidacion ?? '')
  const [tipo, setTipo] = useState<TipoGanancia | ''>(actual.tipo_ganancia ?? '')
  const [porcentaje, setPorcentaje] = useState(
    actual.porcentaje_comision === null ? '' : String(actual.porcentaje_comision).replace('.', ','),
  )
  const [guardado, setGuardado] = useState(false)
  const guardar = useGuardar(configurarLiquidacion, [claves.configLiquidacion])
  const pct = leerImporte(porcentaje)
  const errorPct =
    tipo === 'comision' && porcentaje.trim() !== '' && !(pct > 0 && pct < 100) ? 'Escribe un número mayor a 0 y menor a 100.' : undefined
  const valido = tipo !== 'comision' || (porcentaje.trim() !== '' && !errorPct)
  const cambiar =
    <T,>(fijar: (v: T) => void) =>
    (v: T) => {
      setGuardado(false)
      fijar(v)
    }

  return (
    <form
      className="flex flex-col gap-3"
      aria-label="Liquidación con este proveedor"
      onSubmit={(e) => {
        e.preventDefault()
        guardar
          .mutateAsync({ proveedorId: actual.id, base: base || null, tipo: tipo || null, porcentaje: tipo === 'comision' ? pct : null })
          .then(
            () => setGuardado(true),
            () => {},
          )
      }}
    >
      <p className="text-sm text-slate-600">
        Lo define el administrador. Cada liquidación guarda la regla con la que se hizo: cambiarla después no altera las anteriores.
      </p>
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      {guardado && <Mensaje tipo="exito">Guardado.</Mensaje>}
      <Selector
        etiqueta="¿Cuándo se le debe a la empresa?"
        value={base}
        ayuda={base ? AYUDA_BASE[base] : undefined}
        onChange={(e) => cambiar(setBase)(e.target.value as BaseLiquidacion | '')}
      >
        <option value="">Sin definir</option>
        <option value="vendido">Por lo vendido</option>
        <option value="entregado">Por lo entregado</option>
        <option value="cobrado">Por lo cobrado</option>
      </Selector>
      <Selector
        etiqueta="¿Cómo se calcula la ganancia?"
        value={tipo}
        onChange={(e) => cambiar(setTipo)(e.target.value as TipoGanancia | '')}
        ayuda={
          tipo === 'margen'
            ? 'Para la empresa: cantidad × costo de la empresa. La ganancia es lo que queda.'
            : tipo === 'comision'
              ? 'La ganancia es ese porcentaje del monto liquidado. El resto es para la empresa.'
              : undefined
        }
      >
        <option value="">Sin definir</option>
        <option value="margen">Margen: precio de venta menos costo</option>
        <option value="comision">Porcentaje de comisión</option>
      </Selector>
      {tipo === 'comision' && (
        <Entrada
          etiqueta="Porcentaje de comisión"
          inputMode="decimal"
          value={porcentaje}
          error={errorPct}
          onChange={(e) => cambiar(setPorcentaje)(e.target.value)}
        />
      )}
      <Boton type="submit" disabled={!guardar.puedeGuardar || !valido}>
        Guardar forma de liquidar
      </Boton>
    </form>
  )
}
