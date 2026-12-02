import type { StatusAvaliacao, StatusProjeto } from './types'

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

/** Tamanho de arquivo legível (ex.: 2,4 MB). */
export function tamanho(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`
}

/** Ano escolar legível: 1º a 9º ano; 10 a 12 viram 1ª a 3ª série do ensino médio. */
export const anoTexto = (a: number) => (a <= 9 ? `${a}º ano` : `${a - 9}ª série`)

export const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
