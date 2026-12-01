import type { Perfil, StatusAvaliacao, StatusProjeto, Subcategoria, TipoProjeto } from './types'

export type Tom = 'neutro' | 'info' | 'aviso' | 'sucesso' | 'erro' | 'destaque'

export const statusProjeto: Record<StatusProjeto, { rotulo: string; tom: Tom }> = {
  pendente: { rotulo: 'Pendente', tom: 'neutro' },
  em_avaliacao: { rotulo: 'Em avaliação', tom: 'info' },
  aguardando_revisao: { rotulo: 'Aguardando revisão', tom: 'aviso' },
  revisado: { rotulo: 'Revisado', tom: 'sucesso' },
  rejeitado: { rotulo: 'Rejeitado', tom: 'erro' },
}

/** Mesmo fluxo do projeto (E1). */
export const statusAvaliacao: Record<StatusAvaliacao, { rotulo: string; tom: Tom }> = statusProjeto

export const subcategorias: Record<Subcategoria, string> = {
  scratch_6_7: 'Subcategoria 1 (6º e 7º ano)',
  scratch_8_9: 'Subcategoria 2 (8º e 9º ano)',
  frontend: 'Front-end',
}

export const subcategoriaCurta: Record<Subcategoria, string> = {
  scratch_6_7: 'Sub 1',
  scratch_8_9: 'Sub 2',
  frontend: 'Front-end',
}

export const tipos: Record<TipoProjeto, string> = { scratch: 'Scratch', github: 'GitHub' }

export const perfis: Record<Perfil, { rotulo: string; descricao: string }> = {
  admin: { rotulo: 'Administrador', descricao: 'Tudo, inclusive usuários e rubricas' },
  avaliador: { rotulo: 'Avaliador', descricao: 'Cadastra projetos e corrige avaliações' },
  visualizador: { rotulo: 'Visualizador', descricao: 'Só consulta' },
}

/** Regra do original: 6º/7º = Sub 1; 8º/9º = Sub 2. */
export function subcategoriaPorAno(ano: number | null): Subcategoria | null {
  if (ano === 6 || ano === 7) return 'scratch_6_7'
  if (ano === 8 || ano === 9) return 'scratch_8_9'
  return null
}

export const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
