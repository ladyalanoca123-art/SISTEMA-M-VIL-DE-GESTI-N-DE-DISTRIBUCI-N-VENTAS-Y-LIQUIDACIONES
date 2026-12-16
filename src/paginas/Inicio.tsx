import { useState, type ComponentType, type SVGProps } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/contexto'
import { esAdministrador } from '../auth/tipos'
import { Tarjeta } from '../componentes/Encabezado'
import {
  IconoAviso,
  IconoBandeja,
  IconoCalendario,
  IconoFlechaDerecha,
  IconoMas,
  IconoMoneda,
  IconoReportes,
  IconoTiendas,
  IconoVentas,
} from '../componentes/iconos'
import { formatoBs, formatoFechaLarga } from '../lib/formato'

type Icono = ComponentType<SVGProps<SVGSVGElement>>

/** Totales del día. Solo se llenan con datos reales registrados en el sistema. */
export interface ResumenDelDia {
  ventasDelDia: number
  pagosDelDia: number
  /** null si el dato todavía no existe en el sistema. */
  tiendas: number | null
}

export interface AvisoImportante {
  id: string
  texto: string
}

/**
 * Datos del día para Inicio.
 *
 * Las ventas, los pagos y las tiendas se registran a partir de las Capas 3 a 5:
 * todavía no existen en la base de datos, así que aquí no hay nada que leer y
 * no se inventa ningún número. Cuando esas tablas existan, este es el único
 * lugar que hay que conectar.
 */
function useDatosDelDia(): { resumen: ResumenDelDia | null; avisos: AvisoImportante[] } {
  return { resumen: null, avisos: [] }
}

export function Inicio() {
  const { usuario } = useAuth()
  const { resumen, avisos } = useDatosDelDia()
  const [hoy] = useState(() => new Date())

  return (
    <section className="flex flex-col gap-8">
      <header>
        <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-dorado-600">
          <IconoCalendario className="size-4" />
          {formatoFechaLarga(hoy)}
        </p>
        <h1 className="text-[26px] font-semibold tracking-tight text-marino-900 sm:text-3xl">Hola, {usuario?.nombre ?? ''}</h1>
        <p className="mt-1 text-[15px] text-slate-500">
          {esAdministrador(usuario) ? 'Administrador' : 'Operador'} · Este es el resumen de tu día.
        </p>
      </header>

      <ResumenHoy resumen={resumen} />

      {avisos.length > 0 && <Avisos avisos={avisos} />}

      <AccesosRapidos />
    </section>
  )
}

export function ResumenHoy({ resumen }: { resumen: ResumenDelDia | null }) {
  return (
    <section aria-labelledby="titulo-resumen">
      <h2 id="titulo-resumen" className="mb-3 text-base font-semibold text-marino-900">
        Hoy
      </h2>
      {resumen ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Indicador Icono={IconoVentas} nombre="Ventas del día" valor={formatoBs(resumen.ventasDelDia)} />
          <Indicador Icono={IconoMoneda} nombre="Pagos recibidos hoy" valor={formatoBs(resumen.pagosDelDia)} />
          {resumen.tiendas !== null && <Indicador Icono={IconoTiendas} nombre="Tiendas registradas" valor={String(resumen.tiendas)} />}
        </div>
      ) : (
        <Tarjeta className="flex items-center gap-4 p-5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-marino-50 text-marino-600">
            <IconoBandeja className="size-6" />
          </span>
          <div>
            <p className="font-semibold text-marino-900">Todavía no hay movimientos registrados</p>
            <p className="mt-0.5 text-sm text-slate-500">Cuando se registren ventas y pagos, aquí verás los totales del día en bolivianos (Bs).</p>
          </div>
        </Tarjeta>
      )}
    </section>
  )
}

function Indicador({ Icono, nombre, valor }: { Icono: Icono; nombre: string; valor: string }) {
  return (
    <Tarjeta className="p-5">
      <p className="flex items-center gap-2 text-sm font-medium text-slate-500">
        <Icono className="size-[18px] text-dorado-500" />
        {nombre}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight text-marino-900 tabular-nums">{valor}</p>
    </Tarjeta>
  )
}

export function Avisos({ avisos }: { avisos: AvisoImportante[] }) {
  return (
    <section aria-labelledby="titulo-avisos">
      <h2 id="titulo-avisos" className="mb-3 text-base font-semibold text-marino-900">
        Avisos importantes
      </h2>
      <ul className="flex flex-col gap-2">
        {avisos.map((a) => (
          <li key={a.id} className="flex items-start gap-3 rounded-2xl border border-dorado-200 bg-dorado-50 px-4 py-3 text-[15px] text-dorado-700">
            <IconoAviso className="mt-0.5 size-5 shrink-0" />
            {a.texto}
          </li>
        ))}
      </ul>
    </section>
  )
}

const ACCESOS: { ruta: string; texto: string; detalle: string; Icono: Icono; principal?: boolean }[] = [
  { ruta: '/ventas', texto: 'Registrar venta', detalle: 'Anotar una venta nueva', Icono: IconoMas, principal: true },
  { ruta: '/tiendas', texto: 'Consultar tiendas', detalle: 'Ver las tiendas registradas', Icono: IconoTiendas },
  { ruta: '/reportes', texto: 'Consultar reportes', detalle: 'Ver resúmenes de tu trabajo', Icono: IconoReportes },
]

function AccesosRapidos() {
  return (
    <section aria-labelledby="titulo-accesos">
      <h2 id="titulo-accesos" className="mb-3 text-base font-semibold text-marino-900">
        ¿Qué quieres hacer?
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {ACCESOS.map(({ ruta, texto, detalle, Icono, principal }) => (
          <Link
            key={ruta}
            to={ruta}
            className={`group flex items-center gap-4 rounded-2xl border p-4 shadow-suave transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md sm:flex-col sm:items-start sm:gap-3 sm:p-5 ${
              principal ? 'border-marino-900 bg-marino-900 text-white' : 'border-slate-200/80 bg-white text-marino-900 hover:border-marino-200'
            }`}
          >
            <span
              className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${principal ? 'bg-dorado-400 text-marino-900' : 'bg-marino-50 text-marino-700'}`}
            >
              <Icono className="size-6" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{texto}</span>
              <span className={`block text-sm ${principal ? 'text-marino-200' : 'text-slate-500'}`}>{detalle}</span>
            </span>
            <IconoFlechaDerecha
              className={`size-5 shrink-0 transition-transform group-hover:translate-x-0.5 sm:hidden ${principal ? 'text-dorado-300' : 'text-slate-400'}`}
            />
          </Link>
        ))}
      </div>
    </section>
  )
}
