/**
 * Relatório de avaliações em PDF: monta um HTML de página A4 (sem scripts) com
 * nome do projeto, pontuação e resumo de cada avaliação. No programa, o
 * processo principal transforma esse HTML em PDF (electron/relatorio.cjs).
 *
 * Todo texto que vem dos dados passa por `esc`: o HTML nunca recebe marcação de fora.
 */
import type { LinhaRelatorio } from './api'
import { NOMES_PARTE } from './distribuicao'
import { NOTA_MAXIMA, fmtPontos } from './nota'
import { anoTexto, statusAvaliacao, type Tom } from './rotulos'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const CORES_TOM: Record<Tom, { fundo: string; texto: string }> = {
  neutro: { fundo: '#f2efe4', texto: '#47443b' },
  info: { fundo: '#e6f0fb', texto: '#1f5aa6' },
  aviso: { fundo: '#fff1d6', texto: '#8a5300' },
  sucesso: { fundo: '#e6f5ec', texto: '#1d6b3c' },
  erro: { fundo: '#fdeceb', texto: '#a1281f' },
  destaque: { fundo: '#fff3cc', texto: '#8a6200' },
}

const dataLonga = (d: Date) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const dataCurta = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Cor da barra da nota: verde nas altas, petróleo nas médias, âmbar nas baixas. */
const corDaNota = (n: number) => (n >= 80 ? '#1d6b3c' : n >= 50 ? '#175f6e' : '#b07000')

function selo(status: LinhaRelatorio['status']) {
  const s = statusAvaliacao[status], c = CORES_TOM[s.tom]
  return `<span class="selo" style="background:${c.fundo};color:${c.texto}">${esc(s.rotulo)}</span>`
}

function cartao(l: LinhaRelatorio, posicao: number) {
  const meta = [l.estudante, l.anoEscolar && anoTexto(l.anoEscolar), l.nre && `NRE ${l.nre}`].filter(Boolean) as string[]
  const nota = l.notaFinal
  const partes = l.partes.length
    ? `<div class="partes">${l.partes.map((p) => `<div class="parte"><span>${esc(NOMES_PARTE[p.parte])}</span><b>${fmtPontos(p.pontos)}<small> / ${fmtPontos(p.maximo)}</small></b></div>`).join('')}</div>`
    : ''
  const resumo = l.resumo
    ? `<p class="resumo-texto">${esc(l.resumo)}</p>`
    : '<p class="resumo-texto vazio">Nenhum resumo registrado nesta avaliação.</p>'
  return `
  <article class="cartao">
    <header class="cartao-topo">
      <div class="posicao">${nota === null ? '–' : posicao}</div>
      <div class="titulo">
        <h2>${esc(l.projetoNome)}</h2>
        ${meta.length ? `<p class="meta">${meta.map(esc).join(' · ')}</p>` : ''}
        <p class="meta">${selo(l.status)}${l.revisadoHumanamente ? '<span class="revisada">✓ Revisada por pessoa</span>' : ''}</p>
      </div>
      <div class="nota">
        ${nota === null ? '<span class="nota-num sem">—</span><span class="nota-de">sem nota</span>' : `<span class="nota-num">${fmtPontos(nota)}</span><span class="nota-de">de ${NOTA_MAXIMA} pontos</span>`}
      </div>
    </header>
    ${nota === null ? '' : `<div class="barra"><span style="width:${Math.max(0, Math.min(100, (nota / NOTA_MAXIMA) * 100))}%;background:${corDaNota(nota)}"></span></div>`}
    ${partes}
    <section class="resumo">
      <h3>Resumo da avaliação</h3>
      ${resumo}
    </section>
    <footer class="cartao-pe">Avaliador: ${esc(l.avaliador || '—')} · Atualizada em ${dataCurta(l.atualizadoEm)}</footer>
  </article>`
}

export interface OpcoesRelatorio {
  /** Descrição do filtro aplicado na tela (ex.: "Status: Revisado"); vazio = todas. */
  filtro?: string
  agora?: Date
}

export function htmlRelatorio(linhas: LinhaRelatorio[], o: OpcoesRelatorio = {}) {
  const agora = o.agora ?? new Date()
  const comNota = linhas.filter((l) => l.notaFinal !== null).map((l) => l.notaFinal!)
  const media = comNota.length ? comNota.reduce((a, b) => a + b, 0) / comNota.length : null
  const maior = comNota.length ? Math.max(...comNota) : null
  const revisadas = linhas.filter((l) => l.revisadoHumanamente).length
  let pos = 0
  const posicoes = linhas.map((l) => (l.notaFinal === null ? 0 : ++pos))

  const kpi = (rotulo: string, valor: string, extra = '') => `<div class="kpi"><span>${rotulo}</span><b>${valor}</b>${extra ? `<small>${extra}</small>` : ''}</div>`
  const tabela = `
    <table class="ranking">
      <thead><tr><th class="c">#</th><th>Projeto</th><th>Situação</th><th class="d">Nota</th></tr></thead>
      <tbody>${linhas.map((l, i) => `<tr><td class="c">${posicoes[i] || '–'}</td><td><b>${esc(l.projetoNome)}</b>${l.estudante ? `<br><small>${esc(l.estudante)}</small>` : ''}</td><td>${selo(l.status)}</td><td class="d num">${l.notaFinal === null ? '—' : fmtPontos(l.notaFinal)}</td></tr>`).join('')}</tbody>
    </table>`

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:">
<title>Relatório de avaliações</title>
<style>${CSS}</style>
</head>
<body>
  <header class="capa">
    <div class="marca"><span class="ponto"></span>Ideathon · Avaliação de projetos do Agrinho</div>
    <h1>Relatório de avaliações</h1>
    <p>Gerado em ${dataLonga(agora)}${o.filtro ? ` · Filtro: ${esc(o.filtro)}` : ' · Todas as avaliações'}</p>
  </header>
  <section class="kpis">
    ${kpi('Projetos no relatório', String(linhas.length))}
    ${kpi('Nota média', media === null ? '—' : fmtPontos(Math.round(media * 10) / 10), media === null ? '' : `de ${NOTA_MAXIMA}`)}
    ${kpi('Maior nota', maior === null ? '—' : fmtPontos(maior), maior === null ? '' : `de ${NOTA_MAXIMA}`)}
    ${kpi('Revisadas por pessoa', `${revisadas}`, `de ${linhas.length}`)}
  </section>
  <section>
    <h2 class="secao">Classificação</h2>
    ${tabela}
  </section>
  <h2 class="secao">Avaliações em detalhe</h2>
  ${linhas.map((l, i) => cartao(l, posicoes[i])).join('')}
</body>
</html>`
}

const CSS = `
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font-family: "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; color: #10303a; font-size: 10.5pt; line-height: 1.5; }
.num, .nota-num, .kpi b, .parte b { font-variant-numeric: tabular-nums; }
.capa { background: #0f4c5c; color: #fff; border-radius: 14px; padding: 26px 28px 24px; position: relative; overflow: hidden; }
.capa::after { content: ""; position: absolute; right: -40px; top: -40px; width: 180px; height: 180px; border-radius: 50%; background: #ffc93c; opacity: .9; }
.capa::before { content: ""; position: absolute; right: 70px; bottom: -70px; width: 120px; height: 120px; border-radius: 50%; background: #22707f; }
.marca { font-size: 9pt; letter-spacing: .04em; text-transform: uppercase; color: #cfe6ea; display: flex; align-items: center; gap: 8px; position: relative; z-index: 1; }
.ponto { width: 9px; height: 9px; border-radius: 50%; background: #ffc93c; display: inline-block; }
.capa h1 { font-size: 24pt; line-height: 1.15; margin: 10px 0 6px; position: relative; z-index: 1; }
.capa p { margin: 0; color: #e8f3f5; font-size: 10pt; position: relative; z-index: 1; }
.kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 16px 0 6px; }
.kpi { border: 1px solid #e6e1cf; background: #fffdf6; border-radius: 10px; padding: 10px 12px; }
.kpi span { display: block; font-size: 8.5pt; color: #5f5b4e; }
.kpi b { display: block; font-size: 18pt; line-height: 1.2; color: #0f4c5c; }
.kpi small { color: #7d7868; font-size: 8.5pt; }
.secao { font-size: 13pt; margin: 20px 0 8px; color: #0c3d4a; padding-bottom: 6px; border-bottom: 2px solid #ffc93c; }
.ranking { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
.ranking th { text-align: left; background: #e8f3f5; color: #0c3d4a; font-weight: 600; padding: 6px 8px; }
.ranking th:first-child { border-radius: 6px 0 0 6px; } .ranking th:last-child { border-radius: 0 6px 6px 0; }
.ranking td { padding: 6px 8px; border-bottom: 1px solid #f2efe4; vertical-align: middle; }
.ranking tr { break-inside: avoid; }
.ranking small { color: #5f5b4e; }
.ranking .c { width: 34px; text-align: center; color: #5f5b4e; }
.ranking .d { text-align: right; width: 70px; }
.ranking td.d { font-weight: 700; font-size: 11pt; color: #0f4c5c; }
.selo { display: inline-block; border-radius: 999px; padding: 1px 9px; font-size: 8.5pt; font-weight: 600; white-space: nowrap; }
.cartao { border: 1px solid #e6e1cf; border-radius: 12px; padding: 16px 18px 12px; margin: 0 0 14px; break-inside: avoid; background: #fff; }
.cartao-topo { display: flex; gap: 14px; align-items: flex-start; }
.posicao { flex: none; width: 34px; height: 34px; border-radius: 50%; background: #0f4c5c; color: #fff; font-weight: 700; display: flex; align-items: center; justify-content: center; font-size: 11pt; }
.titulo { flex: 1; min-width: 0; }
.titulo h2 { font-size: 13.5pt; line-height: 1.25; margin: 2px 0 2px; color: #0c3d4a; }
.meta { margin: 2px 0 0; color: #5f5b4e; font-size: 9pt; }
.revisada { margin-left: 8px; color: #1d6b3c; font-size: 8.5pt; font-weight: 600; }
.nota { flex: none; text-align: right; min-width: 90px; }
.nota-num { display: block; font-size: 26pt; font-weight: 800; line-height: 1; color: #0f4c5c; }
.nota-num.sem { color: #a8a28e; }
.nota-de { font-size: 8.5pt; color: #7d7868; }
.barra { height: 7px; background: #f2efe4; border-radius: 99px; margin: 12px 0 0; overflow: hidden; }
.barra span { display: block; height: 100%; border-radius: 99px; }
.partes { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
.parte { border: 1px solid #e6e1cf; border-radius: 8px; padding: 4px 10px; display: flex; gap: 8px; align-items: baseline; font-size: 9pt; color: #47443b; }
.parte b { color: #0f4c5c; font-size: 10.5pt; }
.parte small { color: #7d7868; font-weight: 500; font-size: 8.5pt; }
.resumo { margin-top: 12px; background: #faf8f1; border-left: 3px solid #ffc93c; border-radius: 0 8px 8px 0; padding: 8px 12px; }
.resumo h3 { margin: 0 0 3px; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .05em; color: #8a6200; }
.resumo-texto { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.resumo-texto.vazio { color: #7d7868; font-style: italic; }
.cartao-pe { margin-top: 10px; font-size: 8pt; color: #7d7868; }
`
