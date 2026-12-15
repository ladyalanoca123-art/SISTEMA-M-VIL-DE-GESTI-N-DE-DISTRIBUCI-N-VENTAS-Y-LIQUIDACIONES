import { createContext, useContext } from 'react'
import type { ValorAuth } from './tipos'

export const AuthContext = createContext<ValorAuth | undefined>(undefined)

export function useAuth(): ValorAuth {
  const valor = useContext(AuthContext)
  if (!valor) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return valor
}
