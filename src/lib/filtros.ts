import { useNavigate, useSearch } from '@tanstack/react-router'
import type { Ordem } from './api'

/**
 * Filtros, busca, página e ordenação das listas guardados na URL (N5):
 * recarregar a página ou compartilhar o link mantém a lista do mesmo jeito.
 * Ex.: /projetos?status=pendente&sub=scratch_8_9&pagina=2&ordem=ultimaNota.desc
 */
export interface BuscaLista {
  q?: string
  status?: string
  sub?: string
  rubrica?: string
  pagina?: number
  ordem?: string
}

export function validarBusca(s: Record<string, unknown>): BuscaLista {
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
  const n = Number(s.pagina)
  return { q: str(s.q), status: str(s.status), sub: str(s.sub), rubrica: str(s.rubrica), pagina: Number.isInteger(n) && n > 1 ? n : undefined, ordem: str(s.ordem) }
}

export interface Filtro {
  busca: string
  status: string
  subcategoria: string
  rubricaId: string
  pagina: number
  ordem: Ordem
}

export function useFiltroUrl(ordemPadrao: Ordem) {
  const s = useSearch({ strict: false }) as BuscaLista
  const navegar = useNavigate()
  const [campo, dir] = (s.ordem ?? '').split('.')
  const f: Filtro = {
    busca: s.q ?? '', status: s.status ?? '', subcategoria: s.sub ?? '', rubricaId: s.rubrica ?? '', pagina: s.pagina ?? 1,
    ordem: campo ? { campo, direcao: dir === 'asc' ? 'asc' : 'desc' } : ordemPadrao,
  }
  const paraUrl = (x: Filtro): BuscaLista => {
    const padrao = x.ordem.campo === ordemPadrao.campo && x.ordem.direcao === ordemPadrao.direcao
    return validarBusca({ q: x.busca, status: x.status, sub: x.subcategoria, rubrica: x.rubricaId, pagina: x.pagina, ordem: padrao ? undefined : `${x.ordem.campo}.${x.ordem.direcao}` })
  }
  const definir = (p: Partial<Filtro>) =>
    navegar({ to: '.', replace: 'busca' in p, search: paraUrl({ ...f, ...p }) as never })
  const limpar = () => navegar({ to: '.', search: {} as never })
  return { f, definir, limpar }
}
