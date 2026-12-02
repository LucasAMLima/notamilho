import { NOTA_MAXIMA, calcularNota } from './nota'
import { PARTES, type Cenario, type Configuracao, type NotaCriterio, type Parte, type Projeto, type Rubrica } from './types'

/**
 * Distribuição dos 100 pontos entre PDF, apresentação (PPT) e vídeo.
 *
 * - Pesos: quanto vale cada parte quando os três arquivos vieram (somam 100).
 * - Cenários: as 7 combinações de arquivos presentes. Por padrão, os pontos de
 *   quem falta são redistribuídos entre os presentes, na proporção dos pesos.
 *   Cada cenário pode ser personalizado nas Configurações (soma até 100).
 * - Nota de uma parte = (nota da rubrica ÷ máximo da rubrica) × pontos da parte.
 */
export const NOMES_PARTE: Record<Parte, string> = { pdf: 'PDF', ppt: 'Apresentação (PPT)', video: 'Vídeo' }
/** Com a preposição certa: "rubrica do PDF", "da apresentação", "no vídeo". */
export const DA_PARTE: Record<Parte, string> = { pdf: 'do PDF', ppt: 'da Apresentação (PPT)', video: 'do Vídeo' }
export const NA_PARTE: Record<Parte, string> = { pdf: 'no PDF', ppt: 'na Apresentação (PPT)', video: 'no Vídeo' }
export const NOMES_CURTOS: Record<Parte, string> = { pdf: 'PDF', ppt: 'PPT', video: 'Vídeo' }
/** Partes que a IA pode corrigir; o vídeo é só do professor. */
export const PARTES_COM_IA: Parte[] = ['pdf', 'ppt']

export const PESOS_PADRAO: Record<Parte, number> = { pdf: 30, ppt: 30, video: 40 }

export const chaveCenario = (presentes: Parte[]) => PARTES.filter((p) => presentes.includes(p)).join('+')

/** As 7 combinações possíveis, da mais completa para a menor. */
export const CENARIOS: Parte[][] = [
  ['pdf', 'ppt', 'video'], ['pdf', 'ppt'], ['pdf', 'video'], ['ppt', 'video'], ['pdf'], ['ppt'], ['video'],
]

const meio = (n: number) => Math.round(n * 2) / 2

/** Redistribuição proporcional aos pesos, em meios pontos, somando 100. */
export function cenarioPadrao(pesos: Record<Parte, number>, presentes: Parte[]): Partial<Record<Parte, number>> {
  const ps = PARTES.filter((p) => presentes.includes(p))
  if (!ps.length) return {}
  const soma = ps.reduce((a, p) => a + Math.max(0, pesos[p]), 0)
  const r: Partial<Record<Parte, number>> = {}
  for (const p of ps) r[p] = meio(soma > 0 ? (Math.max(0, pesos[p]) / soma) * NOTA_MAXIMA : NOTA_MAXIMA / ps.length)
  // Ajusta o arredondamento na maior parte para fechar 100
  const total = ps.reduce((a, p) => a + (r[p] ?? 0), 0)
  const maior = ps.reduce((a, p) => ((r[p] ?? 0) > (r[a] ?? 0) ? p : a), ps[0])
  r[maior] = meio((r[maior] ?? 0) + NOTA_MAXIMA - total)
  return r
}

export function configuracaoPadrao(): Configuracao {
  return { pesos: { ...PESOS_PADRAO }, cenarios: {}, rubricas: {} }
}

/** Pontos de cada parte num cenário, seguindo a configuração. */
export function pontosDoCenario(cfg: Configuracao, presentes: Parte[]): Partial<Record<Parte, number>> {
  const c: Cenario | undefined = cfg.cenarios[chaveCenario(presentes)]
  if (c?.personalizado) {
    const r: Partial<Record<Parte, number>> = {}
    for (const p of PARTES) if (presentes.includes(p)) r[p] = c.pontos[p] ?? 0
    return r
  }
  return cenarioPadrao(cfg.pesos, presentes)
}

export function partesPresentes(p: Pick<Projeto, 'pdf' | 'ppt' | 'video'>): Parte[] {
  return PARTES.filter((x) => !!p[x])
}

/** Confere a configuração; devolve a mensagem do primeiro problema ou null. */
export function problemaNaConfiguracao(cfg: Configuracao): string | null {
  for (const p of PARTES) {
    const v = cfg.pesos[p]
    if (!Number.isFinite(v) || v < 0 || v > NOTA_MAXIMA) return `Peso inválido em ${NOMES_PARTE[p]}.`
  }
  const soma = PARTES.reduce((a, p) => a + cfg.pesos[p], 0)
  if (Math.abs(soma - NOTA_MAXIMA) > 0.001) return `Os pesos somam ${soma} e precisam somar ${NOTA_MAXIMA}.`
  for (const ps of CENARIOS) {
    const c = cfg.cenarios[chaveCenario(ps)]
    if (!c?.personalizado) continue
    let total = 0
    for (const p of ps) {
      const v = c.pontos[p] ?? 0
      if (!Number.isFinite(v) || v < 0) return `Valor inválido no cenário ${ps.map((x) => NOMES_CURTOS[x]).join(' + ')}.`
      total += v
    }
    if (total > NOTA_MAXIMA + 0.001) return `O cenário ${ps.map((x) => NOMES_CURTOS[x]).join(' + ')} soma ${total} e passa de ${NOTA_MAXIMA}.`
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
