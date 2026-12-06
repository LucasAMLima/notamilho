import { NOTA_MAXIMA, calcularNota } from './nota'
import { PARTES, type Cenario, type Configuracao, type NotaCriterio, type Parte, type Projeto, type Rubrica } from './types'

/**
 * Distribuição dos 100 pontos entre os arquivos do projeto.
 *
 * Só existem 5 combinações de arquivos:
 * - PDF + vídeo e PPT + vídeo: valem 50 + 50 por padrão (editável em Configurações, somando 100);
 * - só PDF, só PPT ou só vídeo: o projeto é rejeitado.
 * PDF e PPT juntos não são aceitos (o cadastro pede só um dos dois).
 * Nota de uma parte = (nota da rubrica ÷ máximo da rubrica) × pontos da parte.
 */
export const NOMES_PARTE: Record<Parte, string> = { pdf: 'PDF', ppt: 'Apresentação (PPT)', video: 'Vídeo' }
/** Com a preposição certa: "rubrica do PDF", "da apresentação", "no vídeo". */
export const DA_PARTE: Record<Parte, string> = { pdf: 'do PDF', ppt: 'da Apresentação (PPT)', video: 'do Vídeo' }
export const NA_PARTE: Record<Parte, string> = { pdf: 'no PDF', ppt: 'na Apresentação (PPT)', video: 'no Vídeo' }
export const NOMES_CURTOS: Record<Parte, string> = { pdf: 'PDF', ppt: 'PPT', video: 'Vídeo' }
/** Partes que a IA pode corrigir (PDF e PPT pelo Claude, vídeo pelo Gemini). A nota só vale depois da revisão do professor. */
export const PARTES_COM_IA: Parte[] = ['pdf', 'ppt', 'video']

export const chaveCenario = (presentes: Parte[]) => PARTES.filter((p) => presentes.includes(p)).join('+')

/** Combinações que podem ser corrigidas, com os pontos padrão. */
export const PONTOS_PADRAO: Record<string, Partial<Record<Parte, number>>> = {
  'pdf+video': { pdf: 50, video: 50 },
  'ppt+video': { ppt: 50, video: 50 },
}
export const CENARIOS_VALIDOS: Parte[][] = [['pdf', 'video'], ['ppt', 'video']]
/** As 5 combinações possíveis, como aparecem em Configurações. */
export const CENARIOS: Parte[][] = [...CENARIOS_VALIDOS, ['pdf'], ['ppt'], ['video']]

export type SituacaoArquivos = 'valido' | 'rejeitado' | 'pdf_e_ppt' | 'vazio'

/** Em qual das combinações o projeto está. */
export function situacaoDosArquivos(presentes: Parte[]): SituacaoArquivos {
  if (!presentes.length) return 'vazio'
  if (presentes.includes('pdf') && presentes.includes('ppt')) return 'pdf_e_ppt'
  if (presentes.length === 1) return 'rejeitado'
  return 'valido'
}

/** Explicação para o professor de por que o projeto não pode ser corrigido. */
export function motivoDaSituacao(presentes: Parte[]): string | null {
  const s = situacaoDosArquivos(presentes)
  if (s === 'vazio') return 'O projeto ainda não tem arquivos. Anexe o PDF ou o PPT e o vídeo na edição do projeto.'
  if (s === 'pdf_e_ppt') return 'O projeto tem PDF e PPT. Só um dos dois é aceito: deixe o PDF ou o PPT, junto com o vídeo.'
  if (s === 'rejeitado') return `Projeto rejeitado: veio só ${presentes[0] === 'video' ? 'o vídeo' : presentes[0] === 'pdf' ? 'o PDF' : 'o PPT'}. É preciso o PDF ou o PPT junto com o vídeo.`
  return null
}

export function configuracaoPadrao(): Configuracao {
  return { cenarios: Object.fromEntries(Object.entries(PONTOS_PADRAO).map(([k, v]) => [k, { pontos: { ...v } }])), rubricas: {} }
}

/** Pontos de cada parte na combinação do projeto; vazio se a combinação não vale nota. */
export function pontosDoCenario(cfg: Configuracao, presentes: Parte[]): Partial<Record<Parte, number>> {
  if (situacaoDosArquivos(presentes) !== 'valido') return {}
  const k = chaveCenario(presentes)
  const c: Cenario | undefined = cfg.cenarios[k]
  const base = PONTOS_PADRAO[k] ?? {}
  const r: Partial<Record<Parte, number>> = {}
  for (const p of PARTES) if (presentes.includes(p)) r[p] = c?.pontos[p] ?? base[p] ?? 0
  return r
}

export function partesPresentes(p: Pick<Projeto, 'pdf' | 'ppt' | 'video'>): Parte[] {
  return PARTES.filter((x) => !!p[x])
}

/** Confere a configuração; devolve a mensagem do primeiro problema ou null. */
export function problemaNaConfiguracao(cfg: Configuracao): string | null {
  for (const ps of CENARIOS_VALIDOS) {
    const nome = ps.map((x) => NOMES_CURTOS[x]).join(' + ')
    const c = cfg.cenarios[chaveCenario(ps)]
    if (!c) return `Faltam os pontos de ${nome}.`
    let total = 0
    for (const p of ps) {
      const v = c.pontos[p]
      if (v === undefined || !Number.isFinite(v) || v < 0) return `Valor inválido em ${nome}.`
      total += v
    }
    if (Math.abs(total - NOTA_MAXIMA) > 0.001) return `${nome} soma ${total} e precisa somar ${NOTA_MAXIMA}.`
  }
  return null
}

/** Nota de cada parte e o total, já convertidos para os pontos do cenário. */
export function calcularNotaFinal(
  partes: { parte: Parte; rubrica: Rubrica; notas: NotaCriterio[] }[],
  pontos: Partial<Record<Parte, number>>,
) {
  const porParte = partes.map(({ parte, rubrica, notas }) => {
    const n = calcularNota(rubrica, notas)
    const vale = pontos[parte] ?? 0
    const fracao = n.maximoTotal > 0 ? n.total / n.maximoTotal : 0
    return { parte, vale, pontos: Math.round(fracao * vale * 10) / 10, pendentes: n.pendentes, rubricaTotal: n.total, rubricaMaximo: n.maximoTotal }
  })
  const total = Math.round(porParte.reduce((a, p) => a + p.pontos, 0) * 10) / 10
  const maximo = Object.values(pontos).reduce((a: number, v) => a + (v ?? 0), 0)
  return { porParte, total, maximo, pendentes: porParte.reduce((a, p) => a + p.pendentes, 0) }
}
