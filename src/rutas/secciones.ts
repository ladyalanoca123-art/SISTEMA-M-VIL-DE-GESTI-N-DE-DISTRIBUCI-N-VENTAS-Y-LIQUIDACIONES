export interface SeccionConfiguracion {
  ruta: string
  titulo: string
  soloAdministrador: boolean
  capa: number
}

/** Secciones de Configuración según la Capa 1 (5.1). Se completan en capas posteriores. */
export const SECCIONES_CONFIGURACION: SeccionConfiguracion[] = [
  { ruta: 'productos', titulo: 'Productos y precios', soloAdministrador: false, capa: 3 },
  { ruta: 'proveedores', titulo: 'Proveedores', soloAdministrador: true, capa: 3 },
  { ruta: 'usuarios', titulo: 'Usuarios y permisos', soloAdministrador: true, capa: 3 },
  { ruta: 'negocio', titulo: 'Datos del negocio y catálogos', soloAdministrador: true, capa: 3 },
  { ruta: 'parametros', titulo: 'Parámetros comerciales', soloAdministrador: true, capa: 7 },
  { ruta: 'historial', titulo: 'Historial de movimientos', soloAdministrador: true, capa: 9 },
  { ruta: 'respaldo', titulo: 'Respaldo', soloAdministrador: true, capa: 9 },
]
