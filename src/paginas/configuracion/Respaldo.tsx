import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { Boton, Casilla, EstadoConsulta, Insignia, Tarjeta, Volver } from '../../componentes/ui'
import { estadoRegistroAccesos, exportarDatos, registroActivo, ultimosRespaldos } from '../../datos/historial'
import { useGuardar } from '../../datos/useGuardar'
import { formatoFecha } from '../../lib/formato'

const HORAS_ALERTA = 36

/** Respaldo (Capa 1, 2.2): estado de la copia nocturna, del registro de accesos y exportación manual. */
export function Respaldo() {
  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <Encabezado titulo="Respaldo">Copias de seguridad y control de accesos.</Encabezado>
      <RespaldoNocturno />
      <RegistroAccesos />
      <ExportacionManual />
    </section>
  )
}

function RespaldoNocturno() {
  const consulta = useQuery({ queryKey: ['respaldo', 'nocturno'], queryFn: ultimosRespaldos })
  const ultimo = consulta.data?.find((r) => r.tipo === 'nocturno')
  // eslint-disable-next-line react-hooks/purity -- la antigüedad se calcula al mostrar
  const horas = ultimo ? (Date.now() - new Date(ultimo.fecha_hora).getTime()) / 3_600_000 : null
  return (
    <Tarjeta
      titulo="Copia nocturna"
      acciones={
        ultimo && horas !== null && horas <= HORAS_ALERTA ? (
          <Insignia tono="verde">Al día</Insignia>
        ) : (
          <Insignia tono="ambar">Revisar</Insignia>
        )
      }
    >
      <EstadoConsulta cargando={consulta.isLoading} error={consulta.error}>
        {ultimo ? (
          <p className="text-sm text-slate-700">
            Última copia: <strong>{formatoFecha(ultimo.fecha_hora)}</strong>
            {ultimo.bytes !== null && ` · ${(ultimo.bytes / 1024).toFixed(0)} KB`}
            {horas !== null &&
              horas > HORAS_ALERTA &&
              '. Hace más de un día y medio que no se hace una copia: revisa la tarea de respaldo.'}
          </p>
        ) : (
          <p className="text-sm text-slate-700">
            Todavía no hay copias nocturnas. Se activan cuando se configuran el almacenamiento y la clave de cifrado (ver README, Respaldo).
          </p>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Cada noche se hace una copia cifrada fuera de la app y del código. Solo el administrador, con su clave privada, puede abrirla.
        </p>
      </EstadoConsulta>
    </Tarjeta>
  )
}

function RegistroAccesos() {
  const consulta = useQuery({ queryKey: ['respaldo', 'accesos'], queryFn: estadoRegistroAccesos })
  const activo = consulta.data ? registroActivo(consulta.data) : null
  return (
    <Tarjeta
      titulo="Registro de inicios de sesión"
      acciones={
        activo === true ? <Insignia tono="verde">Activo</Insignia> : activo === false ? <Insignia tono="ambar">Inactivo</Insignia> : null
      }
    >
      <EstadoConsulta cargando={consulta.isLoading} error={consulta.error}>
        {activo === false && (
          <Mensaje tipo="aviso">
            Hubo inicios de sesión que no quedaron en el historial. Activa el gancho “Custom Access Token” en el panel de Supabase (ver
            README).
          </Mensaje>
        )}
        <p className="text-sm text-slate-700">
          Último inicio de sesión: {formatoFecha(consulta.data?.ultimo_inicio_auth)} · último registrado en el historial:{' '}
          {formatoFecha(consulta.data?.ultimo_registrado)}
        </p>
      </EstadoConsulta>
    </Tarjeta>
  )
}

function ExportacionManual() {
  const [entiendo, setEntiendo] = useState(false)
  const [hecho, setHecho] = useState(false)
  const exportar = useGuardar(
    async () => {
      const archivo = await exportarDatos()
      const { compartirODescargar } = await import('../../lib/pdfDistribucion')
      return compartirODescargar(archivo)
    },
    [['historial']],
    null,
  )
  return (
    <Tarjeta titulo="Descargar copia completa">
      {exportar.mensajeError && <Mensaje tipo="error">{exportar.mensajeError}</Mensaje>}
      <Mensaje tipo="aviso">
        El archivo contiene todos los datos financieros del negocio sin cifrar: ventas, deudas, pagos y costos. Guárdalo en un lugar privado
        y no lo compartas.
      </Mensaje>
      <Casilla
        etiqueta="Entiendo que el archivo contiene datos financieros"
        checked={entiendo}
        onChange={(e) => setEntiendo(e.target.checked)}
      />
      <Boton
        className="mt-2 w-full"
        disabled={!entiendo || !exportar.puedeGuardar}
        onClick={() =>
          exportar.mutateAsync(undefined).then(
            () => setHecho(true),
            () => {},
          )
        }
      >
        {exportar.isPending ? 'Preparando…' : 'Descargar copia'}
      </Boton>
      {hecho && <p className="mt-2 text-sm text-slate-600">Listo. La descarga quedó anotada en el historial.</p>}
    </Tarjeta>
  )
}
