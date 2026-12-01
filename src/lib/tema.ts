import { useSyncExternalStore } from 'react'

/** N6: tema claro, escuro ou do sistema, guardado neste navegador. */
export type Tema = 'claro' | 'escuro' | 'sistema'
const CHAVE = 'notamilho:tema'
const ouvintes = new Set<() => void>()
const midia = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

function ler(): Tema {
  try { const t = localStorage.getItem(CHAVE); return t === 'claro' || t === 'escuro' ? t : 'sistema' } catch { return 'sistema' }
}
let atual: Tema = ler()

export const temaEscuroAtivo = () => atual === 'escuro' || (atual === 'sistema' && !!midia?.matches)

export function aplicarTema() {
  const escuro = temaEscuroAtivo()
  document.documentElement.classList.toggle('dark', escuro)
  document.documentElement.style.colorScheme = escuro ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#0b181c' : '#0f4c5c')
}
midia?.addEventListener('change', () => { aplicarTema(); ouvintes.forEach((o) => o()) })

export function definirTema(t: Tema) {
  atual = t
  try { localStorage.setItem(CHAVE, t) } catch { /* sem storage */ }
  aplicarTema()
  ouvintes.forEach((o) => o())
}

export function useTema() {
  const tema = useSyncExternalStore((o) => (ouvintes.add(o), () => ouvintes.delete(o)), () => atual)
  const escuro = useSyncExternalStore((o) => (ouvintes.add(o), () => ouvintes.delete(o)), temaEscuroAtivo)
  return { tema, escuro }
}
