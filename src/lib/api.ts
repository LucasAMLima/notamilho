/**
 * Camada de dados do Notamilho (programa local).
 *
 * Os dados ficam num arquivo JSON na pasta escolhida pelo usuário, e os .sb3
 * numa subpasta dela (ver electron/main.cjs). Nada vai para servidor nenhum,
 * exceto o conteúdo do projeto enviado à IA quando o usuário pede a correção
 * automática com a própria chave.
 *
 * As validações abaixo continuam "de servidor": cada gravação confere tipos,
 * tamanhos e listas fechadas, porque o arquivo de dados pode ser editado à mão
 * ou vir de um backup.
 */
import { DESEMPATE_MAXIMO, NOTA_MAXIMA, calcularNota, fmtPontos, maximoDaRubrica, redistribuirIgualmente } from './nota'
import { analisarSb3 } from './sb3'
import { celulaCsv, linkGithubValido, textoLimpo } from './seguranca'
import { ponte } from './armazenamento'
import type {
  Avaliacao, NotaCriterio, Pagina, Projeto, RegistroHistorico, Rubrica,
  StatusAvaliacao, StatusProjeto, Subcategoria,
} from './types'

export interface DB {
  versao: 1
  /** Nome de quem avalia neste computador; vai para o histórico. */
  avaliador: string
  projetos: Projeto[]
  avaliacoes: Avaliacao[]
  rubricas: Rubrica[]
  historico: RegistroHistorico[]
}
const vazio = (): DB => ({ versao: 1, avaliador: '', projetos: [], avaliacoes: [], rubricas: [], historico: [] })

let db: DB = vazio()
let carregado = false

/** Confere a forma do arquivo de dados antes de confiar nele. */
function normalizar(bruto: unknown): DB {
  const j = bruto as Partial<DB> | null
  if (!j || typeof j !== 'object' || !Array.isArray(j.projetos) || !Array.isArray(j.avaliacoes) || !Array.isArray(j.rubricas) || !Array.isArray(j.historico)) {
    throw new ErroApi('O arquivo de dados desta pasta não é do Notamilho ou está corrompido.')
  }
  return { versao: 1, avaliador: typeof j.avaliador === 'string' ? j.avaliador.slice(0, 120) : '', projetos: j.projetos, avaliacoes: j.avaliacoes, rubricas: j.rubricas, historico: j.historico }
}

/** Lê os dados da pasta escolhida. Pasta nova: começa vazia e já cria o arquivo. */
export async function carregarDados() {
  const bruto = await ponte.lerDados()
  if (bruto) {
    let json: unknown
    try { json = JSON.parse(bruto) } catch { throw new ErroApi('O arquivo de dados está corrompido. Restaure uma cópia de segurança ou use o arquivo .anterior da pasta.') }
    db = normalizar(json)
  } else {
    db = vazio()
    await ponte.gravarDados(JSON.stringify(db))
  }
  carregado = true
}
export const dadosCarregados = () => carregado

let fila: Promise<void> = Promise.resolve()
/** Grava o arquivo inteiro, uma gravação por vez, na ordem em que foram pedidas. */
async function persistir() {
  const json = JSON.stringify(db)
  const vez = fila.then(() => ponte.gravarDados(json))
  fila = vez.catch(() => {})
  try { await vez } catch (e) {
    throw new ErroApi(`Não consegui salvar na pasta de dados. ${e instanceof Error ? e.message : ''}`.trim())
  }
}

const agora = () => new Date().toISOString()
const novoId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const clone = <T,>(x: T): T => structuredClone(x)
export class ErroApi extends Error {}

/** Quem está avaliando: o nome digitado em Configurações. */
const autor = () => db.avaliador.trim() || 'Avaliador'

/* ---------------- Configurações ---------------- */

export async function obterAvaliador() {
  return db.avaliador
}
export async function salvarAvaliador(nome: string) {
  db.avaliador = textoLimpo(nome, 120)
  await persistir()
}

/* ---------------- Utilitários de lista ---------------- */

export type Ordem = { campo: string; direcao: 'asc' | 'desc' }
function ordenar<T>(xs: T[], ordem: Ordem | undefined, valor: (x: T, campo: string) => string | number) {
  if (!ordem) return xs
  const f = ordem.direcao === 'asc' ? 1 : -1
  return [...xs].sort((a, b) => {
    const va = valor(a, ordem.campo), vb = valor(b, ordem.campo)
    return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR')) * f
  })
}
function paginar<T>(xs: T[], pagina = 1, porPagina = 25): Pagina<T> {
  const total = xs.length
  const ultima = Math.max(1, Math.ceil(total / porPagina))
  const p = Math.min(Math.max(1, pagina), ultima)
  return { itens: xs.slice((p - 1) * porPagina, p * porPagina), total, pagina: p, porPagina }
}
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const nomeUsuario = (nome: string | null) => nome || '—'

/* ---------------- Dashboard ---------------- */

export async function contadores() {
  const por = (s: StatusProjeto) => db.projetos.filter((p) => p.status === s).length
  return {
    total: db.projetos.length,
    pendentes: por('pendente'),
    emAvaliacao: por('em_avaliacao'),
    aguardando: por('aguardando_revisao'),
    revisados: por('revisado'),
    rejeitados: por('rejeitado'),
    avaliacoesPendentes: por('em_avaliacao') + por('aguardando_revisao'),
  }
}

/* ---------------- Projetos ---------------- */

export interface ProjetoLinha extends Projeto {
  submetidoPor: string
  avaliadoPor: string
  rubricaNome: string
  ultimaNota: number | null
}
function linhaProjeto(p: Projeto): ProjetoLinha {
  const avs = db.avaliacoes.filter((a) => a.projetoId === p.id).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
  const ult = avs.find((a) => a.notaFinal !== null)
  return {
    ...clone(p),
    submetidoPor: nomeUsuario(p.criadoPor),
    avaliadoPor: nomeUsuario(ult?.revisadoPor ?? ult?.criadoPor ?? null),
    rubricaNome: db.rubricas.find((r) => r.id === p.rubricaId)?.nome ?? '—',
    ultimaNota: ult?.notaFinal ?? null,
  }
}

export interface FiltroProjetos {
  busca?: string
  status?: StatusProjeto | ''
  subcategoria?: Subcategoria | ''
  pagina?: number
  ordem?: Ordem
}
export async function listarProjetos(f: FiltroProjetos = {}): Promise<Pagina<ProjetoLinha>> {
  const q = normal(f.busca ?? '')
  let xs = db.projetos.filter(
    (p) =>
      (!q || normal(`${p.nomeProjeto} ${p.nomeEstudante} ${p.nre}`).includes(q)) &&
      (!f.status || p.status === f.status) &&
      (!f.subcategoria || p.subcategoria === f.subcategoria),
  ).map(linhaProjeto)
  xs = ordenar(xs, f.ordem ?? { campo: 'criadoEm', direcao: 'desc' }, (x, c) => (c === 'ultimaNota' ? x.ultimaNota ?? -1 : String((x as unknown as Record<string, unknown>)[c] ?? '')))
  return paginar(xs, f.pagina)
}

export async function obterProjeto(id: string) {
  const p = db.projetos.find((x) => x.id === id)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const avaliacoes = db.avaliacoes
    .filter((a) => a.projetoId === id)
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    .map((a) => ({ ...clone(a), avaliador: nomeUsuario(a.revisadoPor ?? a.criadoPor) }))
  return { projeto: linhaProjeto(p), avaliacoes }
}

export type ProjetoEntrada = Pick<Projeto, 'nomeProjeto' | 'nomeEstudante' | 'nre' | 'tipo' | 'linkProjeto' | 'anoEscolar' | 'subcategoria' | 'status' | 'rubricaId'>

/** Projetos podem repetir o nome (mesmo tema), mas não para o mesmo estudante. */
function duplicado(nomeProjeto: string, nomeEstudante: string, excetoId?: string) {
  return db.projetos.some((p) => p.id !== excetoId && normal(p.nomeProjeto.trim()) === normal(nomeProjeto.trim()) && normal(p.nomeEstudante.trim()) === normal(nomeEstudante.trim()))
}

const STATUS: StatusProjeto[] = ['pendente', 'em_avaliacao', 'aguardando_revisao', 'revisado', 'rejeitado']
const SUBCATEGORIAS: Subcategoria[] = ['scratch_6_7', 'scratch_8_9', 'frontend']

/**
 * Validação "de servidor" do projeto: escolhe campo a campo (nada de gravar o
 * objeto recebido inteiro, que permitiria injetar criadoPor, id etc.),
 * confere tipos, tamanhos, listas fechadas e o link.
 */
function validarProjeto(e: ProjetoEntrada): ProjetoEntrada {
  const tipo = e.tipo === 'github' ? 'github' : e.tipo === 'scratch' ? 'scratch' : null
  if (!tipo) throw new ErroApi('Tipo de projeto inválido.')
  const v: ProjetoEntrada = {
    nomeProjeto: textoLimpo(e.nomeProjeto, 150),
    nomeEstudante: textoLimpo(e.nomeEstudante, 150),
    nre: textoLimpo(e.nre, 80),
    tipo,
    linkProjeto: tipo === 'github' ? textoLimpo(e.linkProjeto, 300) : '',
    anoEscolar: tipo === 'scratch' ? Number(e.anoEscolar) : null,
    subcategoria: e.subcategoria,
    status: e.status,
    rubricaId: String(e.rubricaId ?? ''),
  }
  if (!v.nomeProjeto || !v.nomeEstudante) throw new ErroApi('Preencha o nome do projeto e do estudante.')
  if (tipo === 'github' && !linkGithubValido(v.linkProjeto)) throw new ErroApi('Use o endereço do repositório, como https://github.com/usuario/projeto')
  if (tipo === 'scratch' && !(Number.isInteger(v.anoEscolar) && v.anoEscolar! >= 1 && v.anoEscolar! <= 12)) throw new ErroApi('Ano escolar inválido.')
  if (!SUBCATEGORIAS.includes(v.subcategoria)) throw new ErroApi('Subcategoria inválida.')
  if (!STATUS.includes(v.status)) throw new ErroApi('Status inválido.')
  if (!db.rubricas.some((r) => r.id === v.rubricaId)) throw new ErroApi('Escolha uma rubrica válida.')
  return v
}

/** Copia o .sb3 para a pasta de dados (arquivos-sb3/<id>.sb3). */
async function guardarSb3(id: string, arquivo: File, onProgresso?: (pct: number) => void) {
  onProgresso?.(40)
  try { await ponte.gravarSb3(id, new Uint8Array(await arquivo.arrayBuffer())) } catch (e) {
    throw new ErroApi(`Não consegui copiar o .sb3 para a pasta de dados. ${e instanceof Error ? e.message : ''}`.trim())
  }
  onProgresso?.(100)
}

export async function salvarProjeto(dados: ProjetoEntrada, arquivo: File | null, id?: string, onProgresso?: (pct: number) => void) {
  const u = autor()
  const entrada = validarProjeto(dados)
  if (duplicado(entrada.nomeProjeto, entrada.nomeEstudante, id)) throw new ErroApi(`Já existe o projeto "${entrada.nomeProjeto}" de ${entrada.nomeEstudante}. Projetos com o mesmo nome precisam ser de estudantes diferentes.`)
  if (arquivo) {
    if (!arquivo.name.toLowerCase().endsWith('.sb3')) throw new ErroApi('Envie um arquivo .sb3.')
    if (arquivo.size > 100 * 1024 * 1024) throw new ErroApi('O arquivo passa de 100 MB.')
    if (arquivo.size < 22) throw new ErroApi('O arquivo .sb3 está vazio ou corrompido.')
    onProgresso?.(10)
  }
  let evid = null
  if (arquivo) {
    try { evid = await analisarSb3(arquivo) } catch (err) { throw new ErroApi(err instanceof Error ? err.message : 'Não consegui analisar o .sb3.') }
  }
  if (id) {
    const p = db.projetos.find((x) => x.id === id)
    if (!p) throw new ErroApi('Projeto não encontrado.')
    Object.assign(p, entrada)
    const av = db.avaliacoes.find((a) => a.projetoId === p.id)
    if (av) av.status = p.status
    if (arquivo) {
      await guardarSb3(p.id, arquivo, onProgresso)
      p.sb3Nome = textoLimpo(arquivo.name, 200); p.sb3Evidencias = evid; p.sb3AnalisadoEm = agora()
    }
    await persistir()
    return clone(p)
  }
  if (entrada.tipo === 'scratch' && !arquivo) throw new ErroApi('Envie o arquivo .sb3 do projeto.')
  const p: Projeto = {
    ...entrada,
    id: novoId('p'),
    sb3Nome: arquivo ? textoLimpo(arquivo.name, 200) : '',
    sb3Evidencias: evid,
    sb3AnalisadoEm: evid ? agora() : null,
    criadoPor: u,
    criadoEm: agora(),
  }
  if (arquivo) await guardarSb3(p.id, arquivo, onProgresso)
  db.projetos.unshift(p)
  await persistir()
  return clone(p)
}

export async function reanalisarSb3(id: string) {
  const p = db.projetos.find((x) => x.id === id)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const bytes = await ponte.lerSb3(id)
  if (!bytes) throw new ErroApi('O arquivo .sb3 deste projeto não está na pasta de dados. Envie o arquivo de novo na edição do projeto.')
  p.sb3Evidencias = await analisarSb3(new File([bytes as BlobPart], p.sb3Nome || 'projeto.sb3'))
  p.sb3AnalisadoEm = agora()
  await persistir()
}

/** Mostra o .sb3 do projeto no Explorador de Arquivos. */
export async function mostrarSb3(id: string) {
  await ponte.mostrarSb3(id)
}

export async function excluirProjeto(id: string) {
  const avs = db.avaliacoes.filter((a) => a.projetoId === id).map((a) => a.id)
  db.projetos = db.projetos.filter((p) => p.id !== id)
  db.avaliacoes = db.avaliacoes.filter((a) => a.projetoId !== id)
  db.historico = db.historico.filter((h) => !avs.includes(h.avaliacaoId))
  await persistir()
  await ponte.excluirSb3(id).catch(() => {})
}

export interface LinhaCsv { nomeProjeto: string; nomeEstudante: string; linkProjeto: string; nre: string; erro?: string }
/** Lê CSV de projetos GitHub. Detecta separador ; ou , como no original. */
export function lerCsvProjetos(texto: string): LinhaCsv[] {
  const linhas = texto.replace(/\r/g, '').split('\n').filter((l) => l.trim())
  if (!linhas.length) return []
  const sep = (linhas[0].match(/;/g)?.length ?? 0) >= (linhas[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const cab = linhas[0].split(sep).map((c) => normal(c.trim().replace(/^"|"$/g, '')))
  const idx = (...nomes: string[]) => cab.findIndex((c) => nomes.some((n) => c.includes(n)))
  const iP = idx('projeto'), iE = idx('estudante', 'aluno'), iL = idx('link', 'github', 'url'), iN = idx('nre')
  return linhas.slice(1).map((l) => {
    const c = l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''))
    const linha: LinhaCsv = { nomeProjeto: c[iP] ?? '', nomeEstudante: c[iE] ?? '', linkProjeto: c[iL] ?? '', nre: iN >= 0 ? c[iN] ?? '' : '' }
    if (!linha.nomeProjeto || !linha.nomeEstudante) linha.erro = 'Falta nome do projeto ou do estudante'
    else if (duplicado(linha.nomeProjeto, linha.nomeEstudante)) linha.erro = 'Já existe este projeto para este estudante'
    else if (!linkGithubValido(linha.linkProjeto)) linha.erro = 'Link do GitHub inválido'
    return linha
  })
}
export async function importarCsvProjetos(linhas: LinhaCsv[], rubricaId: string) {
  const u = autor()
  if (!db.rubricas.some((r) => r.id === rubricaId)) throw new ErroApi('Escolha a rubrica dos projetos importados.')
  if (linhas.length > 2000) throw new ErroApi('Importe no máximo 2.000 linhas por vez.')
  // Revalida aqui: as linhas vêm do navegador e não são confiáveis.
  const validas = linhas
    .map((l) => ({ nomeProjeto: textoLimpo(l.nomeProjeto, 150), nomeEstudante: textoLimpo(l.nomeEstudante, 150), nre: textoLimpo(l.nre, 80), linkProjeto: textoLimpo(l.linkProjeto, 300) }))
    .filter((l) => l.nomeProjeto && l.nomeEstudante && linkGithubValido(l.linkProjeto) && !duplicado(l.nomeProjeto, l.nomeEstudante))
  for (const l of validas) {
    db.projetos.unshift({
      id: novoId('p'), nomeProjeto: l.nomeProjeto, nomeEstudante: l.nomeEstudante, nre: l.nre, tipo: 'github',
      linkProjeto: l.linkProjeto, sb3Nome: '', sb3Evidencias: null, sb3AnalisadoEm: null, anoEscolar: null,
      subcategoria: 'frontend', status: 'pendente', rubricaId, criadoPor: u, criadoEm: agora(),
    })
  }
  await persistir()
  return validas.length
}

/* ---------------- Avaliações ---------------- */

export interface AvaliacaoLinha extends Avaliacao {
  projetoNome: string
  estudante: string
  subcategoria: Subcategoria
  rubricaNome: string
  avaliador: string
}
function linhaAvaliacao(a: Avaliacao): AvaliacaoLinha {
  const p = db.projetos.find((x) => x.id === a.projetoId)
  return {
    ...clone(a),
    projetoNome: p?.nomeProjeto ?? '—',
    estudante: p?.nomeEstudante ?? '—',
    subcategoria: p?.subcategoria ?? 'frontend',
    rubricaNome: db.rubricas.find((r) => r.id === a.rubricaId)?.nome ?? '—',
    avaliador: nomeUsuario(a.revisadoPor ?? a.criadoPor),
  }
}
export interface FiltroAvaliacoes {
  busca?: string
  status?: StatusAvaliacao | ''
  subcategoria?: Subcategoria | ''
  rubricaId?: string
  pagina?: number
  ordem?: Ordem
}
function filtrarAvaliacoes(f: FiltroAvaliacoes) {
  const q = normal(f.busca ?? '')
  const xs = db.avaliacoes.map(linhaAvaliacao).filter(
    (a) =>
      (!q || normal(`${a.projetoNome} ${a.estudante}`).includes(q)) &&
      (!f.status || a.status === f.status) &&
      (!f.subcategoria || a.subcategoria === f.subcategoria) &&
      (!f.rubricaId || a.rubricaId === f.rubricaId),
  )
  return ordenar(xs, f.ordem ?? { campo: 'atualizadoEm', direcao: 'desc' }, (x, c) => (c === 'notaFinal' ? x.notaFinal ?? -1 : String((x as unknown as Record<string, unknown>)[c] ?? '')))
}
export async function listarAvaliacoes(f: FiltroAvaliacoes = {}) {
  return paginar(filtrarAvaliacoes(f), f.pagina)
}

/** CSV no formato da planilha oficial: critérios com nível de 0 a 3 e nota final. */
export async function exportarCsv(f: FiltroAvaliacoes) {
  const xs = filtrarAvaliacoes(f)
  const rubs = db.rubricas.filter((r) => xs.some((a) => a.rubricaId === r.id))
  const crits = rubs.flatMap((r) => r.criterios)
  const esc = celulaCsv
  const cab = ['Projeto', 'Estudante', 'NRE', 'Subcategoria', 'Rubrica', ...crits.map((c) => c.nome), 'Nota final', 'Status']
  const linhas = xs.map((a) => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    return [
      a.projetoNome, a.estudante, p?.nre ?? '', a.subcategoria, a.rubricaNome,
      ...crits.map((c) => {
        const n = a.notas.find((x) => x.criterioId === c.id)
        if (!n) return ''
        if (c.desempate) return n.notaLivre === null ? '' : fmtPontos(n.notaLivre)
        if (n.zerado) return 0
        return c.niveis.find((l) => l.id === n.nivelId)?.nivel ?? ''
      }),
      a.notaFinal === null ? '' : fmtPontos(a.notaFinal), a.status,
    ].map(esc).join(';')
  })
  return '﻿' + [cab.map(esc).join(';'), ...linhas].join('\n')
}

export async function obterAvaliacao(id: string) {
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const projeto = db.projetos.find((p) => p.id === a.projetoId)!
  const rubrica = db.rubricas.find((r) => r.id === a.rubricaId)!
  return { avaliacao: linhaAvaliacao(a), projeto: clone(projeto), rubrica: clone(rubrica) }
}

function notasVazias(r: Rubrica): NotaCriterio[] {
  return r.criterios.map((c) => ({ criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }))
}

export async function criarAvaliacao(projetoId: string) {
  const u = autor()
  const p = db.projetos.find((x) => x.id === projetoId)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const existente = db.avaliacoes.find((a) => a.projetoId === projetoId)
  if (existente) throw new ErroApi('Este projeto já tem avaliação. Cada projeto tem uma só.')
  const r = db.rubricas.find((x) => x.id === p.rubricaId)
  if (!r) throw new ErroApi('O projeto não tem rubrica definida.')
  const a: Avaliacao = {
    id: novoId('a'), projetoId, rubricaId: r.id, status: 'em_avaliacao', notaFinal: null, resumo: '',
    revisadoHumanamente: false, notas: notasVazias(r), criadoPor: u, revisadoPor: null, criadoEm: agora(), atualizadoEm: agora(),
  }
  db.avaliacoes.push(a)
  p.status = 'em_avaliacao'
  db.historico.push({ id: novoId('h'), avaliacaoId: a.id, usuarioId: u, acao: 'criada', modelo: null, nota: null, observacao: '', em: agora() })
  await persistir()
  return a.id
}

export type Situacao = 'aguardando_revisao' | 'revisado' | 'rejeitado'
export interface RevisaoEntrada {
  notas: NotaCriterio[]
  resumo: string
  situacao: Situacao
  observacao: string
}
/**
 * Validação "de servidor" das notas: cada nota precisa apontar para um
 * critério, nível e itens da própria rubrica; nota livre só no desempate,
 * de 0 a DESEMPATE_MAXIMO. Impede gravar pontos que a rubrica não permite.
 */
function validarNotas(r: Rubrica, notas: NotaCriterio[]): NotaCriterio[] {
  if (!Array.isArray(notas) || notas.length > r.criterios.length) throw new ErroApi('Notas inválidas.')
  return notas.map((n) => {
    const c = r.criterios.find((x) => x.id === n.criterioId)
    if (!c) throw new ErroApi('Nota para um critério que não está na rubrica.')
    const nivel = n.nivelId === null ? null : c.niveis.find((l) => l.id === n.nivelId)
    if (nivel === undefined) throw new ErroApi(`Nível inválido em "${c.nome}".`)
    const itensValidos = new Set(c.niveis.flatMap((l) => l.itens.map((i) => i.id)))
    const itens = Array.isArray(n.itensMarcados) ? n.itensMarcados.filter((i) => itensValidos.has(i)) : []
    let notaLivre: number | null = null
    if (c.desempate && n.notaLivre !== null && n.notaLivre !== undefined) {
      notaLivre = Number(n.notaLivre)
      if (!Number.isFinite(notaLivre) || notaLivre < 0 || notaLivre > DESEMPATE_MAXIMO) throw new ErroApi(`A nota de desempate vai de 0 a ${DESEMPATE_MAXIMO}.`)
    }
    return {
      criterioId: c.id, nivelId: c.desempate ? null : nivel?.id ?? null, itensMarcados: [...new Set(itens)],
      zerado: !!n.zerado && c.permiteZerar, notaLivre, justificativa: textoLimpo(n.justificativa, 4000),
    }
  })
}
const SITUACOES: Situacao[] = ['aguardando_revisao', 'revisado', 'rejeitado']

export async function salvarRevisao(id: string, e: RevisaoEntrada) {
  const u = autor()
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const r = db.rubricas.find((x) => x.id === a.rubricaId)!
  if (!SITUACOES.includes(e.situacao)) throw new ErroApi('Situação inválida.')
  const notas = validarNotas(r, e.notas)
  const nota = calcularNota(r, notas)
  const humano = e.situacao !== 'aguardando_revisao'
  Object.assign(a, {
    notas, resumo: textoLimpo(e.resumo, 8000), status: e.situacao, revisadoHumanamente: humano,
    notaFinal: nota.total, revisadoPor: humano ? u : a.revisadoPor, atualizadoEm: agora(),
  })
  const p = db.projetos.find((x) => x.id === a.projetoId)
  if (p) p.status = e.situacao
  db.historico.push({ id: novoId('h'), avaliacaoId: id, usuarioId: u, acao: 'revisao_manual', modelo: null, nota: nota.total, observacao: textoLimpo(e.observacao, 2000), em: agora() })
  await persistir()
  return nota
}

export interface IaCriterio { criterioId: string; nivel: number | null; itensAtendidos: string[]; zerado: boolean; notaDesempate: number | null; justificativa: string }

/**
 * Correção automática com a IA (Claude), usando a chave cadastrada em Configurações.
 * O processo principal lê o .sb3 da pasta (ou baixa o repositório público do GitHub),
 * manda para a IA junto com a rubrica e devolve um nível por critério.
 * A resposta é conferida aqui contra a rubrica antes de virar sugestão na tela.
 */
export async function avaliarComIA(id: string): Promise<{ notas: NotaCriterio[]; resumo: string }> {
  const u = autor()
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const r = db.rubricas.find((x) => x.id === a.rubricaId)
  const p = db.projetos.find((x) => x.id === a.projetoId)
  if (!r || !p) throw new ErroApi('Projeto ou rubrica não encontrados.')
  if (!(await ponte.iaTemChave())) throw new ErroApi('Cadastre sua chave da IA em Configurações para usar a correção automática.')
  const resposta = await ponte.iaAvaliar({
    rubrica: r, desempateMaximo: DESEMPATE_MAXIMO,
    projeto: { id: p.id, nomeProjeto: p.nomeProjeto, tipo: p.tipo, anoEscolar: p.anoEscolar, linkProjeto: p.linkProjeto },
  })
  const dados = resposta.dados as { resumo?: unknown; criterios?: IaCriterio[] }
  const porCriterio = new Map((Array.isArray(dados?.criterios) ? dados.criterios : []).map((c) => [c.criterioId, c]))
  const brutas: NotaCriterio[] = r.criterios.map((c) => {
    const ia = porCriterio.get(c.id)
    if (!ia) return { criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }
    const desempate = c.desempate && typeof ia.notaDesempate === 'number' ? Math.min(DESEMPATE_MAXIMO, Math.max(0, ia.notaDesempate)) : null
    return {
      criterioId: c.id,
      nivelId: c.desempate ? null : c.niveis.find((l) => l.nivel === ia.nivel)?.id ?? null,
      itensMarcados: Array.isArray(ia.itensAtendidos) ? ia.itensAtendidos.map(String) : [],
      zerado: !!ia.zerado,
      notaLivre: desempate,
      justificativa: String(ia.justificativa ?? ''),
    }
  })
  const notas = validarNotas(r, brutas)
  const total = calcularNota(r, notas).total
  db.historico.push({ id: novoId('h'), avaliacaoId: id, usuarioId: u, acao: 'ia', modelo: textoLimpo(resposta.modelo, 80), nota: total, observacao: 'Sugestão da IA por critério.', em: agora() })
  await persistir()
  return { notas, resumo: textoLimpo(String(dados?.resumo ?? ''), 8000) }
}

export async function historicoDaAvaliacao(id: string) {
  return db.historico
    .filter((h) => h.avaliacaoId === id)
    .sort((a, b) => b.em.localeCompare(a.em))
    .map((h): RegistroHistorico & { usuario: string } => ({ ...clone(h), usuario: nomeUsuario(h.usuarioId) }))
}

/** Próxima avaliação a corrigir (N2): em avaliação primeiro, depois aguardando revisão. */
export async function proximaPendente(excetoId: string) {
  const ordem: StatusProjeto[] = ['em_avaliacao', 'aguardando_revisao']
  for (const s of ordem) {
    const a = db.avaliacoes.filter((x) => x.id !== excetoId && x.status === s).sort((x, y) => x.criadoEm.localeCompare(y.criadoEm))[0]
    if (a) return a.id
  }
  return null
}

/* ---------------- Rubricas ---------------- */

export async function listarRubricas() {
  return db.rubricas.map((r) => ({
    ...clone(r),
    totalCriterios: r.criterios.length,
    emUso: db.projetos.filter((p) => p.rubricaId === r.id).length,
  }))
}
export async function obterRubrica(id: string) {
  const r = db.rubricas.find((x) => x.id === id)
  if (!r) throw new ErroApi('Rubrica não encontrada.')
  return clone(r)
}
export async function salvarRubrica(r: Rubrica) {
  if (!textoLimpo(r.nome, 150)) throw new ErroApi('Dê um nome à rubrica.')
  if (r.criterios.length > 50) throw new ErroApi('Uma rubrica pode ter no máximo 50 critérios.')
  for (const c of r.criterios) {
    if (!Number.isFinite(c.peso) || c.peso < 0 || c.peso > 100) throw new ErroApi(`Peso inválido em "${c.nome}".`)
    if (c.niveis.some((l) => !Number.isFinite(l.pontos) || l.pontos < 0 || l.pontos > NOTA_MAXIMA)) throw new ErroApi(`Pontos inválidos em "${c.nome}".`)
  }
  const maximo = maximoDaRubrica(r)
  if (maximo > NOTA_MAXIMA) throw new ErroApi(`A nota máxima da rubrica soma ${fmtPontos(maximo)} pontos e não pode passar de ${NOTA_MAXIMA}. Use "Distribuir igualmente" ou reduza os pontos dos níveis.`)
  const i = db.rubricas.findIndex((x) => x.id === r.id)
  if (i >= 0) db.rubricas[i] = clone(r)
  else db.rubricas.push(clone(r))
  await persistir()
  return clone(r)
}
export async function excluirRubrica(id: string) {
  if (db.projetos.some((p) => p.rubricaId === id)) throw new ErroApi('Há projetos usando esta rubrica. Troque a rubrica deles antes de excluir.')
  db.rubricas = db.rubricas.filter((r) => r.id !== id)
  await persistir()
}
export function rubricaVazia(nome = 'Nova rubrica'): Rubrica {
  return { id: novoId('rub'), nome, descricao: '', versao: '1.0', ativa: false, criterios: [] }
}

export const LIMITE_ARQUIVO_RUBRICA = 10 * 1024 * 1024

function base64(bytes: Uint8Array) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

interface IaRubrica {
  nome: string; descricao: string
  criterios: { nome: string; foco: string; desempate: boolean; permiteZerar: boolean; condicaoZerar: string; niveis: { nivel: number; pontos: number; descricao: string; regra: string; itens: { texto: string; obrigatorio: boolean }[] }[] }[]
}

/**
 * Importação de rubrica com a IA: aceita texto colado, .txt/.md/.csv ou PDF.
 * Devolve um rascunho que o usuário confere e ajusta no editor antes de usar.
 */
export async function importarRubricaComIA(entrada: { texto?: string; arquivo?: File }): Promise<Rubrica> {
  if (!(await ponte.iaTemChave())) throw new ErroApi('Cadastre sua chave da IA em Configurações para importar com IA.')
  const arq = entrada.arquivo
  if (arq && arq.size > LIMITE_ARQUIVO_RUBRICA) throw new ErroApi('O arquivo passa de 10 MB.')
  let pedido: { texto?: string; pdfBase64?: string; nomeArquivo?: string }
  if (arq) {
    const bytes = new Uint8Array(await arq.arrayBuffer())
    const ehPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 // %PDF
    if (ehPdf) pedido = { pdfBase64: base64(bytes), nomeArquivo: arq.name }
    else if (/\.(txt|md|csv|tsv)$/i.test(arq.name)) pedido = { texto: new TextDecoder().decode(bytes) }
    else throw new ErroApi('Envie a rubrica em PDF ou em texto (.txt, .md, .csv). Para Word ou Excel, salve como PDF antes.')
  } else pedido = { texto: entrada.texto ?? '' }
  if (!pedido.pdfBase64 && !pedido.texto?.trim()) throw new ErroApi('Cole o texto da rubrica.')

  const { dados } = await ponte.iaImportarRubrica(pedido)
  const ia = dados as IaRubrica
  if (!ia || !Array.isArray(ia.criterios) || !ia.criterios.length) throw new ErroApi('A IA não encontrou critérios neste documento.')
  const r = rubricaVazia(textoLimpo(ia.nome, 150) || 'Rubrica importada')
  r.descricao = textoLimpo(ia.descricao, 2000)
  r.criterios = ia.criterios.slice(0, 50).map((c, i) => {
    const id = novoId('c')
    const niveis = [0, 1, 2, 3].map((k) => {
      const n = c.niveis?.find((x) => x.nivel === k)
      return {
        id: `${id}-n${k}`, nivel: k,
        pontos: Math.max(0, Math.min(NOTA_MAXIMA, Number(n?.pontos) || 0)),
        descricao: textoLimpo(n?.descricao, 80) || ['Inicial', 'Básico', 'Bom', 'Pleno'][k],
        regra: textoLimpo(n?.regra, 300),
        itens: (n?.itens ?? []).slice(0, 30).map((it, x) => ({ id: `${id}-n${k}-i${x}`, texto: textoLimpo(it.texto, 500), obrigatorio: !!it.obrigatorio })).filter((it) => it.texto),
      }
    })
    return {
      id, nome: textoLimpo(c.nome, 120) || `Critério ${i + 1}`, foco: textoLimpo(c.foco, 500), peso: 1, ordem: i + 1,
      desempate: !!c.desempate, permiteZerar: !!c.permiteZerar, condicaoZerar: textoLimpo(c.condicaoZerar, 300), niveis,
    }
  })
  // Sem pontos no documento, ou somando mais de 100: distribui igualmente (o usuário ajusta no editor).
  const max = maximoDaRubrica(r)
  if (max === 0 || max > NOTA_MAXIMA) r.criterios = redistribuirIgualmente(r.criterios)
  return r
}
