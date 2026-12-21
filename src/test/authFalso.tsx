import type { ReactNode } from 'react'
import { AuthContext } from '../auth/contexto'
import type { Perfil, ValorAuth } from '../auth/tipos'

export const ADMIN: Perfil = {
  id: 'a',
  nombre: 'Ana',
  rol: 'administrador',
  activo: true,
  puede_vender_credito: false,
  puede_registrar_pagos: false,
  puede_ver_deudas: false,
  puede_dar_descuentos: false,
}
export const OPERADOR: Perfil = { ...ADMIN, id: 'o', nombre: 'Omar', rol: 'operador' }

export function valorAuth(parcial: Partial<ValorAuth> = {}): ValorAuth {
  return {
    estado: 'sin_sesion',
    usuario: null,
    aviso: null,
    enLinea: true,
    sesionVerificada: false,
    recuperandoContrasena: false,
    iniciarSesion: async () => null,
    cerrarSesion: async () => {},
    terminarRecuperacion: () => {},
    ...parcial,
  }
}

export function ConAuth({ valor, children }: { valor: ValorAuth; children: ReactNode }) {
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
