import type { Criterio, NotaCriterio, Rubrica } from './types'

export interface ResultadoNota {
  /** Soma dos critérios regulares (o que a tela antiga chamava de "nota calculada") */
  criterios: number
  /** Nota livre do critério de desempate */
  desempate: number
  /** O que é salvo como nota final: critérios + desempate */
  total: number
  maximo: number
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
      maximo += Math.max(0, ...c.niveis.map((l) => l.pontos))
    }
    if (!criterioCompleto(c, n)) pendentes++
  }
  return { criterios, desempate, total: criterios + desempate, maximo, pendentes }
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
