/** Fluxo único (E1): vale para o projeto e para a sua única avaliação (E2). */
export type StatusProjeto = 'pendente' | 'em_avaliacao' | 'aguardando_revisao' | 'revisado' | 'rejeitado'
export type StatusAvaliacao = StatusProjeto

/** As três partes avaliadas de cada projeto. */
export type Parte = 'pdf' | 'ppt' | 'video'
export const PARTES: Parte[] = ['pdf', 'ppt', 'video']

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

/** PDF ou apresentação copiados para a pasta de dados (anexos/<projeto>/<parte>.<ext>). */
export interface AnexoArquivo {
  nome: string
  ext: string
  tamanho: number
  em: string
}

/** O vídeo não é copiado: guarda onde ele está (arquivo no computador ou link). */
export interface VideoRef {
  tipo: 'arquivo' | 'link'
  endereco: string
  nome: string
  em: string
}

export interface Projeto {
  id: string
  nomeProjeto: string
  nomeEstudante: string
  nre: string
  anoEscolar: number | null
  pdf: AnexoArquivo | null
  ppt: AnexoArquivo | null
  video: VideoRef | null
  status: StatusProjeto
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

/** Correção de uma parte com a rubrica escolhida para ela. */
export interface ParteAvaliacao {
  rubricaId: string
  notas: NotaCriterio[]
}

/**
 * Desempate no ranking: projetos revisados com a mesma nota final são ordenados
 * (sugestão do Claude a partir dos relatórios, decisão do professor) e a nota
 * final ganha um pequeno ajuste para que não fiquem mais empatados.
 */
export interface Desempate {
  /** Nota final calculada pela rubrica, antes do ajuste. */
  notaBase: number
  /** O que foi somado à nota base (zero para o primeiro colocado, negativo para os outros). */
  ajuste: number
  /** Nota em que os projetos estavam empatados. */
  notaEmpate: number
  /** Posição no grupo de empatados (1 = à frente) e quantos estavam empatados. */
  posicao: number
  empatados: number
  /** "Critério desempate": por que este projeto ficou à frente (ou atrás) dos outros empatados. */
  criterio: string
  /** Modelo que sugeriu a ordem (null quando o professor ordenou sem IA). */
  modelo: string | null
  por: string
  em: string
}

export interface Avaliacao {
  id: string
  projetoId: string
  status: StatusAvaliacao
  notaFinal: number | null
  resumo: string
  revisadoHumanamente: boolean
  partes: Partial<Record<Parte, ParteAvaliacao>>
  /** Rejeitada pelo programa por ter um arquivo só (volta para correção se os arquivos forem completados). */
  rejeitadoAutomatico?: boolean
  /** Desempate aplicado no ranking (some se a nota da rubrica mudar). */
  desempate?: Desempate
  /** Pontos de cada parte usados no último salvamento (o cenário daquele momento). */
  distribuicao: Partial<Record<Parte, number>> | null
  criadoPor: string
  revisadoPor: string | null
  criadoEm: string
  atualizadoEm: string
}

/** Pontos de cada parte numa combinação válida de arquivos (ex.: "pdf+video"). */
export interface Cenario {
  pontos: Partial<Record<Parte, number>>
}

export interface Configuracao {
  /** Só "pdf+video" e "ppt+video"; as outras combinações são rejeitadas. */
  cenarios: Record<string, Cenario>
  /** Rubrica usada em cada parte. */
  rubricas: Partial<Record<Parte, string>>
}

export type AcaoHistorico = 'criada' | 'ia' | 'revisao_manual' | 'rejeitada' | 'desempate'

export interface RegistroHistorico {
  id: string
  avaliacaoId: string
  /** Parte avaliada (na sugestão da IA). */
  parte?: Parte
  /** Nome de quem fez (Configurações → seu nome). */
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
