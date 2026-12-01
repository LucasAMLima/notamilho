import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import * as api from './api'
import type { Perfil, Usuario } from './types'

interface Sessao {
  usuario: Usuario | null
  entrar: (email: string, senha: string) => Promise<Usuario>
  sair: () => Promise<void>
  atualizar: () => void
  pode: (...perfis: Perfil[]) => boolean
}
const Ctx = createContext<Sessao | null>(null)

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(() => api.usuarioDaSessao())
  const atualizar = useCallback(() => setUsuario(api.usuarioDaSessao()), [])
  const valor = useMemo<Sessao>(() => ({
    usuario,
    entrar: async (e, s) => { const u = await api.entrar(e, s); setUsuario(u); return u },
    sair: async () => { await api.sair(); setUsuario(null) },
    atualizar,
    pode: (...perfis) => !!usuario && perfis.includes(usuario.perfil),
  }), [usuario, atualizar])
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useSessao() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSessao fora do provedor')
  return s
}
