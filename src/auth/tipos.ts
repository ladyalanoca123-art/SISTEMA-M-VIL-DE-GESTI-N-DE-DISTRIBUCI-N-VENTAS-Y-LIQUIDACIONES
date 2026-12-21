export type Rol = 'administrador' | 'operador'

export interface Perfil {
  id: string
  nombre: string
  rol: Rol
  activo: boolean
  puede_vender_credito: boolean
  puede_registrar_pagos: boolean
  puede_ver_deudas: boolean
  puede_dar_descuentos: boolean
}

export type EstadoSesion = 'cargando' | 'sin_sesion' | 'con_sesion'

export interface ValorAuth {
  estado: EstadoSesion
  usuario: Perfil | null
  /** Mensaje para mostrar en la pantalla de ingreso (sesión vencida, usuario desactivado...). */
  aviso: string | null
  enLinea: boolean
  /**
   * true solo cuando hay conexión, la sesión es válida y el estado, rol y permisos
   * del usuario se leyeron de la base de datos en esta conexión (Capa 1, 7.5).
   * Ninguna operación se permite mientras sea false.
   */
  sesionVerificada: boolean
  recuperandoContrasena: boolean
  iniciarSesion: (correo: string, contrasena: string) => Promise<string | null>
  cerrarSesion: (aviso?: string) => Promise<void>
  terminarRecuperacion: () => void
}

export const esAdministrador = (usuario: Perfil | null) => usuario?.rol === 'administrador'
