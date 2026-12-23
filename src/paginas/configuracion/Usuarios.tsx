import { useState } from 'react'
import { useAuth } from '../../auth/contexto'
import { Encabezado } from '../../componentes/Encabezado'
import { Mensaje } from '../../componentes/formulario'
import { AreaTexto, Boton, Casilla, Entrada, EstadoConsulta, Insignia, Selector, Tarjeta, Volver } from '../../componentes/ui'
import { actualizarUsuario, registrarUsuario, type CambioUsuario } from '../../datos/catalogos'
import { claves, useCuentasPendientes, useUsuarios } from '../../datos/consultas'
import type { CuentaPendiente, UsuarioApp } from '../../datos/tipos'
import { useGuardar } from '../../datos/useGuardar'

export function Usuarios() {
  const usuarios = useUsuarios()
  const pendientes = useCuentasPendientes()
  const [editando, setEditando] = useState<UsuarioApp | null>(null)

  return (
    <section className="flex flex-col gap-4">
      <Volver to="/configuracion" texto="Configuración" />
      <Encabezado titulo="Usuarios y permisos" />

      {editando && <EditarUsuario usuario={editando} alTerminar={() => setEditando(null)} />}

      <EstadoConsulta cargando={usuarios.isLoading} error={usuarios.error}>
        <ul className="divide-y divide-slate-200 rounded-xl bg-superficie" aria-label="Lista de usuarios">
          {(usuarios.data ?? []).map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => setEditando(u)}
                className="flex w-full items-center justify-between gap-2 px-4 py-4 text-left hover:bg-slate-50"
              >
                <span className="min-w-0">
                  <span className="block font-medium">{u.nombre}</span>
                  <span className="block truncate text-sm text-slate-500">{u.correo}</span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <Insignia tono={u.rol === 'administrador' ? 'verde' : 'gris'}>
                    {u.rol === 'administrador' ? 'Administrador' : 'Operador'}
                  </Insignia>
                  {!u.activo && <Insignia tono="ambar">Desactivado</Insignia>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </EstadoConsulta>

      <Tarjeta titulo="Cuentas por dar de alta">
        <p className="mb-3 text-sm text-slate-500">
          Las cuentas se crean o se invitan desde el panel de Supabase (Authentication → Users). Aquí aparecen para asignarles nombre y rol.
        </p>
        <EstadoConsulta cargando={pendientes.isLoading} error={pendientes.error}>
          {(pendientes.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-500">No hay cuentas pendientes.</p>
          ) : (
            <div className="flex flex-col gap-4">
              {(pendientes.data ?? []).map((c) => (
                <AltaUsuario key={c.id} cuenta={c} />
              ))}
            </div>
          )}
        </EstadoConsulta>
      </Tarjeta>
    </section>
  )
}

function AltaUsuario({ cuenta }: { cuenta: CuentaPendiente }) {
  const [nombre, setNombre] = useState('')
  const [rol, setRol] = useState<UsuarioApp['rol']>('operador')
  const guardar = useGuardar(
    () => registrarUsuario(cuenta.id, nombre.trim(), rol),
    [claves.usuarios, claves.pendientes],
    'Usuario registrado exitosamente',
  )
  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3"
      onSubmit={(e) => {
        e.preventDefault()
        guardar.mutate(undefined)
      }}
    >
      <p className="font-medium">{cuenta.correo}</p>
      {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
      <Entrada etiqueta="Nombre" id={`nombre-${cuenta.id}`} value={nombre} onChange={(e) => setNombre(e.target.value)} />
      <Selector etiqueta="Rol" id={`rol-${cuenta.id}`} value={rol} onChange={(e) => setRol(e.target.value as UsuarioApp['rol'])}>
        <option value="operador">Operador</option>
        <option value="administrador">Administrador</option>
      </Selector>
      <Boton type="submit" variante="guardar" disabled={!guardar.puedeGuardar || nombre.trim() === ''}>
        Dar de alta
      </Boton>
    </form>
  )
}

function EditarUsuario({ usuario, alTerminar }: { usuario: UsuarioApp; alTerminar: () => void }) {
  const { usuario: yo } = useAuth()
  const soyYo = yo?.id === usuario.id
  const [datos, setDatos] = useState<CambioUsuario>({
    id: usuario.id,
    nombre: usuario.nombre,
    rol: usuario.rol,
    activo: usuario.activo,
    puede_vender_credito: usuario.puede_vender_credito,
    puede_registrar_pagos: usuario.puede_registrar_pagos,
    puede_ver_deudas: usuario.puede_ver_deudas,
    puede_dar_descuentos: usuario.puede_dar_descuentos,
    motivo: '',
  })
  const guardar = useGuardar(actualizarUsuario, [claves.usuarios], 'Usuario guardado exitosamente')
  const cambiar = <K extends keyof CambioUsuario>(k: K, v: CambioUsuario[K]) => setDatos((d) => ({ ...d, [k]: v }))

  return (
    <Tarjeta titulo={`Editar: ${usuario.nombre}`}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          guardar.mutateAsync({ ...datos, nombre: datos.nombre.trim() }).then(alTerminar, () => {})
        }}
      >
        {guardar.mensajeError && <Mensaje tipo="error">{guardar.mensajeError}</Mensaje>}
        <Entrada etiqueta="Nombre" value={datos.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
        <Selector etiqueta="Rol" value={datos.rol} disabled={soyYo} onChange={(e) => cambiar('rol', e.target.value as UsuarioApp['rol'])}>
          <option value="operador">Operador</option>
          <option value="administrador">Administrador</option>
        </Selector>
        {datos.rol === 'operador' && (
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium text-slate-700">Permisos del operador</legend>
            <Casilla
              etiqueta="Puede vender al crédito"
              checked={datos.puede_vender_credito}
              onChange={(e) => cambiar('puede_vender_credito', e.target.checked)}
            />
            <Casilla
              etiqueta="Puede registrar pagos"
              checked={datos.puede_registrar_pagos}
              onChange={(e) => cambiar('puede_registrar_pagos', e.target.checked)}
            />
            <Casilla
              etiqueta="Puede ver deudas"
              checked={datos.puede_ver_deudas}
              onChange={(e) => cambiar('puede_ver_deudas', e.target.checked)}
            />
            <Casilla
              etiqueta="Puede dar descuentos"
              ayuda="Puede cambiar el precio de una venta o entrega y guardar precios especiales por tienda."
              checked={datos.puede_dar_descuentos}
              onChange={(e) => cambiar('puede_dar_descuentos', e.target.checked)}
            />
          </fieldset>
        )}
        <Casilla
          etiqueta="Usuario activo"
          ayuda={soyYo ? 'No puedes desactivarte a ti mismo.' : 'Al desactivarlo pierde el acceso de inmediato.'}
          disabled={soyYo}
          checked={datos.activo}
          onChange={(e) => cambiar('activo', e.target.checked)}
        />
        <AreaTexto etiqueta="Motivo del cambio (opcional)" value={datos.motivo} onChange={(e) => cambiar('motivo', e.target.value)} />
        <div className="flex gap-2">
          <Boton variante="secundario" className="flex-1" onClick={alTerminar}>
            Cancelar
          </Boton>
          <Boton type="submit" variante="guardar" className="flex-1" disabled={!guardar.puedeGuardar || datos.nombre.trim() === ''}>
            Guardar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  )
}
