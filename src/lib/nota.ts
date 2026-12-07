import type { Criterio, NotaCriterio, Rubrica } from './types'

/** Nota máxima que um projeto pode receber: critérios + desempate. */
export const NOTA_MAXIMA = 100
/** A nota livre de desempate vai de 0 a este valor e entra no total. */
export const DESEMPATE_MAXIMO = 10
/** Forma padrão dos níveis (Inicial, Básico, Bom, Pleno) como fração do máximo do critério. */
const PROPORCAO_NIVEIS = [0.2, 0.6, 0.8, 1]

const meioPonto = (n: number) => Math.round(n * 2) / 2

/** Pontos com vírgula decimal (22,5) e sem casas quando inteiro (até 2 casas, por causa do ajuste de desempate). */
export const fmtPontos = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

/** Maior pontuação possível de um critério regular (o nível mais alto). */
export const maximoDoCriterio = (c: Criterio) => Math.max(0, ...c.niveis.map((l) => l.pontos))

/** Nota máxima possível da rubrica: soma dos critérios regulares + desempate. */
export function maximoDaRubrica(r: Pick<Rubrica, 'criterios'>): number {
  return r.criterios.reduce((a, c) => a + (c.desempate ? DESEMPATE_MAXIMO : maximoDoCriterio(c)), 0)
}

/**
 * Divide igualmente entre `qtd` critérios regulares os pontos que sobram de
 * 100 depois do desempate, em passos de meio ponto. Se a divisão não for
 * exata, o resto (de meio em meio ponto) vai para os primeiros critérios.
 * Ex.: 90 em 6 = 15 cada; 90 em 4 = 22,5 cada; 90 em 7 = 13 nos 5 primeiros e 12,5 nos 2 últimos.
 */
export function maximosIguais(qtd: number, desempates = 1): number[] {
  if (qtd <= 0) return []
  const meios = Math.max(0, NOTA_MAXIMA - desempates * DESEMPATE_MAXIMO) * 2
  const base = Math.floor(meios / qtd)
  const resto = meios - base * qtd
  return Array.from({ length: qtd }, (_, i) => (base + (i < resto ? 1 : 0)) / 2)
}

/** Pontos dos 4 níveis padrão para um critério que vale `maximo`. */
export const niveisPadrao = (maximo: number) => PROPORCAO_NIVEIS.map((p, k) => (k === PROPORCAO_NIVEIS.length - 1 ? maximo : meioPonto(maximo * p)))

/**
 * Redistribui os 100 pontos igualmente entre os critérios regulares,
 * mantendo a proporção entre os níveis de cada critério.
 */
export function redistribuirIgualmente(criterios: Criterio[]): Criterio[] {
  const ordenados = [...criterios].sort((a, b) => a.ordem - b.ordem).filter((c) => !c.desempate)
  const maximos = maximosIguais(ordenados.length, criterios.filter((c) => c.desempate).length)
  const novo = new Map(ordenados.map((c, i) => [c.id, maximos[i]]))
  return criterios.map((c) => {
    const alvo = novo.get(c.id)
    if (alvo === undefined || !c.niveis.length) return c
    const atual = maximoDoCriterio(c)
    const padrao = niveisPadrao(alvo)
    const porPontos = [...c.niveis].sort((a, b) => a.pontos - b.pontos)
    return {
      ...c,
      niveis: c.niveis.map((l) => {
        if (l.pontos === atual) return { ...l, pontos: alvo }
        if (atual > 0) return { ...l, pontos: meioPonto((l.pontos / atual) * alvo) }
        const k = porPontos.indexOf(l)
        return { ...l, pontos: padrao[Math.min(k, padrao.length - 1)] }
      }),
    }
  })
}

export interface ResultadoNota {
  /** Soma dos critérios regulares (o que a tela antiga chamava de "nota calculada") */
  criterios: number
  /** Nota livre do critério de desempate */
  desempate: number
  /** O que é salvo como nota final: critérios + desempate */
  total: number
  /** Máximo dos critérios regulares */
  maximo: number
  /** Máximo possível do total (critérios + desempate); 100 nas rubricas padrão */
  maximoTotal: number
  pendentes: number
}

export function pontosDoCriterio(c: Criterio, n: NotaCriterio | undefined): number {
  if (!n) return 0
  if (c.desempate) return n.notaLivre ?? 0
  if (n.zerado) return 0
  const nivel = c.niveis.find((l) => l.id === n.nivelId)
  return nivel ? nivel.pontos : 0
}

export function criterioCompleto(c: Criterio, n: NotaCriterio | undefined): boolean {
  if (!n) return false
  if (c.desempate) return n.notaLivre !== null
  return n.zerado || n.nivelId !== null
}

/**
 * Função única de cálculo, usada na tela e no salvamento.
 * Corrige o problema do original, que mostrava 75 e salvava 84.
 */
export function calcularNota(r: Rubrica, notas: NotaCriterio[]): ResultadoNota {
  let criterios = 0
  let desempate = 0
  let maximo = 0
  let pendentes = 0
  for (const c of r.criterios) {
    const n = notas.find((x) => x.criterioId === c.id)
    const p = pontosDoCriterio(c, n)
    if (c.desempate) desempate += p
    else {
      criterios += p
      maximo += maximoDoCriterio(c)
    }
    if (!criterioCompleto(c, n)) pendentes++
  }
  return { criterios, desempate, total: criterios + desempate, maximo, maximoTotal: maximoDaRubrica(r), pendentes }
}

/** Itens obrigatórios do nível escolhido que não foram marcados (aviso, sem bloquear). */
export function obrigatoriosFaltando(c: Criterio, n: NotaCriterio | undefined): string[] {
  if (!n || !n.nivelId) return []
  const nivel = c.niveis.find((l) => l.id === n.nivelId)
  if (!nivel) return []
  return nivel.itens.filter((i) => i.obrigatorio && !n.itensMarcados.includes(i.id)).map((i) => i.texto)
}

/** Quantos itens a regra textual do nível exige ("no mínimo 2", "todos"). null = sem número na regra. */
export function minimoDaRegra(regra: string, totalItens: number): number | null {
  const r = regra.toLowerCase()
  if (/n[aã]o atende/.test(r)) return 0
  if (/todos/.test(r)) return totalItens
  const m = r.match(/m[ií]nimo\s+(?:de\s+)?(\d+)/) ?? r.match(/(\d+)\s+(?:dos|de)\s+itens/)
  return m ? Number(m[1]) : null
}

/**
 * N3: sugere o nível a partir dos itens marcados. Um nível é atingido quando
 * a quantidade de itens marcados dele atende a regra e todos os obrigatórios
 * estão marcados. Vale o nível mais alto atingido; sem nenhum, o mais baixo.
 */
export function sugerirNivel(c: Criterio, n: NotaCriterio | undefined): string | null {
  if (c.desempate || !c.niveis.length || !n) return null
  const niveis = [...c.niveis].sort((a, b) => a.pontos - b.pontos)
  let melhor: string | null = null
  for (const l of niveis) {
    const marcados = l.itens.filter((i) => n.itensMarcados.includes(i.id)).length
    const minimo = minimoDaRegra(l.regra, l.itens.length) ?? (l.itens.length ? l.itens.length : 0)
    const obrigOk = l.itens.every((i) => !i.obrigatorio || n.itensMarcados.includes(i.id))
    if (l.itens.length === 0 && minimo > 0) continue
    if (marcados >= minimo && obrigOk) melhor = l.id
  }
  if (!n.itensMarcados.length) return null
  return melhor ?? niveis[0].id
}
