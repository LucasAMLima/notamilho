export type Perfil = 'admin' | 'avaliador' | 'visualizador'

export interface Usuario {
  id: string
  nome: string
  email: string
  perfil: Perfil
  /** Obriga a troca de senha no próximo acesso (criação ou reset). */
  trocarSenha: boolean
  criadoEm: string
}

export type TipoProjeto = 'scratch' | 'github'
export type Subcategoria = 'scratch_6_7' | 'scratch_8_9' | 'frontend'
/** Fluxo único (E1): vale para o projeto e para a sua única avaliação (E2). */
export type StatusProjeto = 'pendente' | 'em_avaliacao' | 'aguardando_revisao' | 'revisado' | 'rejeitado'
export type StatusAvaliacao = StatusProjeto

export interface ItemNivel {
  id: string
  texto: string
  obrigatorio: boolean
}

export interface Nivel {
  id: string
  /** 0 a 3, como na planilha oficial */
  nivel: number
  pontos: number
  descricao: string
  /** Regra textual, ex.: "atende no mínimo 2 dos itens" */
  regra: string
  itens: ItemNivel[]
}

export interface Criterio {
  id: string
  nome: string
  foco: string
  peso: number
  ordem: number
  desempate: boolean
  permiteZerar: boolean
  condicaoZerar: string
  niveis: Nivel[]
}

export interface Rubrica {
  id: string
  nome: string
  descricao: string
  versao: string
  ativa: boolean
  criterios: Criterio[]
}

export interface Sb3Sprite {
  nome: string
  scripts: number
  blocos: number
  fantasias: number
  sons: number
  eventos: string[]
  simulacao: string[]
}

export interface Sb3Evidencias {
  sprites: Sb3Sprite[]
  totais: {
    sprites: number
    scripts: number
    blocos: number
    variaveis: number
    listas: number
    fantasias: number
    sons: number
    blocosProprios: number
  }
  eventos: string[]
}

export interface Projeto {
  id: string
  nomeProjeto: string
  nomeEstudante: string
  nre: string
  tipo: TipoProjeto
  linkProjeto: string
  sb3Nome: string
  sb3Evidencias: Sb3Evidencias | null
  sb3AnalisadoEm: string | null
  anoEscolar: number | null
  subcategoria: Subcategoria
  status: StatusProjeto
  rubricaId: string
  criadoPor: string
  criadoEm: string
}

export interface NotaCriterio {
  criterioId: string
  nivelId: string | null
  itensMarcados: string[]
  zerado: boolean
  /** Nota livre, usada só no critério de desempate */
  notaLivre: number | null
  justificativa: string
}

export interface Avaliacao {
  id: string
  projetoId: string
  rubricaId: string
  status: StatusAvaliacao
  notaFinal: number | null
  resumo: string
  revisadoHumanamente: boolean
  notas: NotaCriterio[]
  criadoPor: string
  revisadoPor: string | null
  criadoEm: string
  atualizadoEm: string
}

export type AcaoHistorico = 'criada' | 'ia' | 'revisao_manual'

export interface RegistroHistorico {
  id: string
  avaliacaoId: string
  usuarioId: string
  acao: AcaoHistorico
  modelo: string | null
  nota: number | null
  observacao: string
  em: string
}

export interface Pagina<T> {
  itens: T[]
  total: number
  pagina: number
  porPagina: number
}
