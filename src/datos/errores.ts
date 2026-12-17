interface ErrorBase {
  code?: string
  message?: string
  details?: string | null
}

/** Convierte un error de la base de datos en un mensaje claro para el usuario. */
export function mensajeDeError(error: unknown): string {
  const e = (error ?? {}) as ErrorBase
  const texto = e.message ?? ''
  if (!navigator.onLine || /fetch|network/i.test(texto)) return 'Sin conexión. No se guardó nada; inténtalo cuando tengas internet.'
  switch (e.code) {
    case '23505':
      return 'Ya existe un registro con ese dato (código, código de barras o nombre).'
    case '42501':
      return 'No tienes permiso para hacer esta operación.'
    case '23514':
    case 'P0002':
    case 'SDV01':
    case 'SDV02':
    case '40001':
      return texto || 'Hay un dato no válido.'
    case '23503':
      return 'Falta un dato relacionado (por ejemplo, el proveedor).'
    default:
      return 'No se pudo guardar. Inténtalo de nuevo.'
  }
}

export class ErrorDatos extends Error {
  code?: string
  detalle?: string | null
  constructor(origen: ErrorBase) {
    super(mensajeDeError(origen))
    this.code = origen.code
    this.detalle = origen.details
  }
}
