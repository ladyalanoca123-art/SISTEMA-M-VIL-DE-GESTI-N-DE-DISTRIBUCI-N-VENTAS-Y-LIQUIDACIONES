import { IconoConfiguracion, IconoInicio, IconoReportes, IconoTiendas, IconoVentas } from './iconos'

/** Las 5 pestañas de la barra inferior (Capa 1, sección 5). */
export const PESTANAS = [
  { ruta: '/', texto: 'Inicio', Icono: IconoInicio },
  { ruta: '/ventas', texto: 'Ventas', Icono: IconoVentas },
  { ruta: '/tiendas', texto: 'Tiendas', Icono: IconoTiendas },
  { ruta: '/reportes', texto: 'Reportes', Icono: IconoReportes },
  { ruta: '/configuracion', texto: 'Configuración', Icono: IconoConfiguracion },
] as const
