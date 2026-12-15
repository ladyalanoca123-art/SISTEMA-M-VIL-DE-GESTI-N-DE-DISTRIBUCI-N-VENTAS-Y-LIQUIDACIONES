import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  asegurarPropietario,
  borrarDatosDeLaApp,
  borrarTodo,
  inactividadVencida,
  registrarActividad,
} from '../lib/datosLocales'
import { AuthContext } from './contexto'
import { guardarCopiaPerfil, leerCopiaPerfil, leerPerfil } from './perfil'
import type { EstadoSesion, Perfil, ValorAuth } from './tipos'

const AVISO_INACTIVIDAD = 'Se cerró la sesión por inactividad.'
const AVISO_SIN_ACCESO = 'Tu usuario no está activo o no tiene acceso. Consulta con el administrador.'
const AVISO_SESION_VENCIDA = 'Tu sesión ya no es válida. Ingresa de nuevo.'
const EVENTOS_ACTIVIDAD = ['pointerdown', 'keydown', 'touchstart', 'scroll'] as const

interface Props {
  cliente: SupabaseClient
  minutosInactividad: number
  children: ReactNode
}

export function AuthProvider({ cliente, minutosInactividad, children }: Props) {
  const [estado, setEstado] = useState<EstadoSesion>('cargando')
  const [usuario, setUsuario] = useState<Perfil | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [enLinea, setEnLinea] = useState(() => navigator.onLine)
  const [sesionVerificada, setSesionVerificada] = useState(false)
  const [recuperandoContrasena, setRecuperandoContrasena] = useState(false)
  const usuarioIdRef = useRef<string | null>(null)

  const limpiarEstado = useCallback((nuevoAviso: string | null) => {
    usuarioIdRef.current = null
    setUsuario(null)
    setSesionVerificada(false)
    setAviso(nuevoAviso)
    setEstado('sin_sesion')
  }, [])

  const cerrarSesion = useCallback(
    async (nuevoAviso?: string) => {
      try {
        // scope "local": revoca en el servidor el token de renovación de esta sesión.
        await cliente.auth.signOut({ scope: 'local' })
      } catch {
        // Sin conexión no se puede revocar en el servidor, pero el celular se limpia igual.
      }
      await borrarTodo()
      limpiarEstado(nuevoAviso ?? null)
    },
    [cliente, limpiarEstado],
  )

  /** Lee de nuevo el estado, rol y permisos del usuario en la base de datos. */
  const establecerSesion = useCallback(
    async (sesion: Session | null) => {
      if (!sesion) {
        await borrarDatosDeLaApp()
        limpiarEstado(null)
        return
      }
      const usuarioId = sesion.user.id
      await asegurarPropietario(usuarioId)
      usuarioIdRef.current = usuarioId

      const resultado = await leerPerfil(cliente, usuarioId)
      if (usuarioIdRef.current !== usuarioId) return

      if (resultado.tipo === 'sin_acceso') {
        await cerrarSesion(AVISO_SIN_ACCESO)
        return
      }
      if (resultado.tipo === 'sin_conexion') {
        // Sin conexión solo se muestra la copia del último perfil leído; no habilita operaciones.
        const copia = leerCopiaPerfil(usuarioId)
        if (!copia) {
          usuarioIdRef.current = null
          setUsuario(null)
          setSesionVerificada(false)
          setAviso('Sin conexión. Conéctate a internet para ingresar.')
          setEstado('sin_sesion')
          return
        }
        setUsuario(copia)
        setSesionVerificada(false)
        setEstado('con_sesion')
        return
      }
      guardarCopiaPerfil(resultado.perfil)
      setUsuario(resultado.perfil)
      setSesionVerificada(navigator.onLine)
      setAviso(null)
      setEstado('con_sesion')
    },
    [cliente, cerrarSesion, limpiarEstado],
  )

  // Sesión inicial y cambios de sesión.
  useEffect(() => {
    const { data } = cliente.auth.onAuthStateChange((evento, sesion) => {
      // No se llama a Supabase dentro del aviso para no bloquear su cola interna.
      setTimeout(() => {
        if (evento === 'INITIAL_SESSION') {
          if (sesion && inactividadVencida(minutosInactividad)) {
            void cerrarSesion(AVISO_INACTIVIDAD)
            return
          }
          void establecerSesion(sesion)
        } else if (evento === 'SIGNED_IN') {
          registrarActividad()
          if (usuarioIdRef.current !== sesion?.user.id) void establecerSesion(sesion)
        } else if (evento === 'PASSWORD_RECOVERY') {
          setRecuperandoContrasena(true)
          registrarActividad()
          void establecerSesion(sesion)
        } else if (evento === 'SIGNED_OUT') {
          void borrarDatosDeLaApp().then(() => limpiarEstado(null))
        }
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [cliente, establecerSesion, cerrarSesion, limpiarEstado, minutosInactividad])

  // Al recuperar la conexión: renovar la sesión y volver a leer estado, rol y permisos
  // antes de permitir operar (Capa 1, 7.5, sincronización, paso 1).
  useEffect(() => {
    const alPerderConexion = () => {
      setEnLinea(false)
      setSesionVerificada(false)
    }
    const alRecuperarConexion = async () => {
      setEnLinea(true)
      setSesionVerificada(false)
      if (!usuarioIdRef.current) return
      const { data, error } = await cliente.auth.refreshSession()
      if (error || !data.session) {
        await cerrarSesion(AVISO_SESION_VENCIDA)
        return
      }
      await establecerSesion(data.session)
    }
    window.addEventListener('offline', alPerderConexion)
    window.addEventListener('online', alRecuperarConexion)
    return () => {
      window.removeEventListener('offline', alPerderConexion)
      window.removeEventListener('online', alRecuperarConexion)
    }
  }, [cliente, cerrarSesion, establecerSesion])

  // Cierre por inactividad (RF-04). La última actividad se guarda en el celular,
  // así que también se aplica si la app estuvo cerrada.
  useEffect(() => {
    if (estado !== 'con_sesion') return
    let ultimoRegistro = 0
    const alActuar = () => {
      const ahora = Date.now()
      if (ahora - ultimoRegistro > 15_000) {
        ultimoRegistro = ahora
        registrarActividad(ahora)
      }
    }
    const revisar = () => {
      if (inactividadVencida(minutosInactividad)) void cerrarSesion(AVISO_INACTIVIDAD)
    }
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return
      revisar()
    }
    alActuar()
    EVENTOS_ACTIVIDAD.forEach((e) => window.addEventListener(e, alActuar, { passive: true }))
    document.addEventListener('visibilitychange', alVolver)
    const intervalo = window.setInterval(revisar, 30_000)
    return () => {
      EVENTOS_ACTIVIDAD.forEach((e) => window.removeEventListener(e, alActuar))
      document.removeEventListener('visibilitychange', alVolver)
      window.clearInterval(intervalo)
    }
  }, [estado, minutosInactividad, cerrarSesion])

  const iniciarSesion = useCallback(
    async (correo: string, contrasena: string) => {
      if (!navigator.onLine) return 'Sin conexión. Conéctate a internet para ingresar.'
      setAviso(null)
      const { error } = await cliente.auth.signInWithPassword({ email: correo, password: contrasena })
      if (!error) return null
      if (error.status === 400 || /invalid/i.test(error.message)) return 'Correo o contraseña incorrectos.'
      return 'No se pudo ingresar. Revisa tu conexión e inténtalo de nuevo.'
    },
    [cliente],
  )

  const terminarRecuperacion = useCallback(() => setRecuperandoContrasena(false), [])

  const valor = useMemo<ValorAuth>(
    () => ({
      estado,
      usuario,
      aviso,
      enLinea,
      sesionVerificada: sesionVerificada && enLinea,
      recuperandoContrasena,
      iniciarSesion,
      cerrarSesion,
      terminarRecuperacion,
    }),
    [estado, usuario, aviso, enLinea, sesionVerificada, recuperandoContrasena, iniciarSesion, cerrarSesion, terminarRecuperacion],
  )

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}
