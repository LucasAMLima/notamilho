/**
 * Camada de dados do Ideathon (programa local).
 *
 * Os dados ficam num arquivo JSON na pasta escolhida pelo usuário, e as cópias
 * do PDF e da apresentação de cada projeto numa subpasta dela (ver
 * electron/anexos.cjs). O vídeo fica onde está: guardamos só o caminho ou o link.
 * Nada vai para servidor nenhum, exceto a parte do projeto enviada à IA quando
 * o usuário pede a correção automática com a própria chave.
 *
 * As validações abaixo continuam "de servidor": cada gravação confere tipos,
 * tamanhos e listas fechadas, porque o arquivo de dados pode ser editado à mão
 * ou vir de um backup.
 */
import { DESEMPATE_MAXIMO, NOTA_MAXIMA, calcularNota, fmtPontos, maximoDaRubrica, redistribuirIgualmente } from './nota'
import { celulaCsv, textoLimpo } from './seguranca'
import { ponte, type ArquivoNaPasta, type LeituraPastaProjetos } from './armazenamento'
import {
  CENARIOS_VALIDOS, DA_PARTE, NA_PARTE, NOMES_CURTOS, NOMES_PARTE, PARTES_COM_IA, calcularNotaFinal, chaveCenario, configuracaoPadrao, motivoDaSituacao,
  partesPresentes, pontosDoCenario, problemaNaConfiguracao, situacaoDosArquivos,
} from './distribuicao'
import {
  PARTES,
  type AnexoArquivo, type Avaliacao, type Configuracao, type Desempate, type NotaCriterio, type Pagina, type Parte, type ParteAvaliacao, type Projeto,
  type RegistroHistorico, type Rubrica, type StatusAvaliacao, type StatusProjeto, type VideoRef,
} from './types'

export interface DB {
  versao: 1
  /** Nome de quem avalia neste computador; vai para o histórico. */
  avaliador: string
  projetos: Projeto[]
  avaliacoes: Avaliacao[]
  rubricas: Rubrica[]
  historico: RegistroHistorico[]
  /** Pontos de PDF + vídeo e PPT + vídeo, e rubrica de cada parte. */
  configuracao: Configuracao
}
const vazio = (): DB => ({ versao: 1, avaliador: '', projetos: [], avaliacoes: [], rubricas: [], historico: [], configuracao: configuracaoPadrao() })

let db: DB = vazio()
let carregado = false

/** Confere a forma do arquivo de dados antes de confiar nele. */
function normalizar(bruto: unknown): DB {
  const j = bruto as Partial<DB> | null
  if (!j || typeof j !== 'object' || !Array.isArray(j.projetos) || !Array.isArray(j.avaliacoes) || !Array.isArray(j.rubricas) || !Array.isArray(j.historico)) {
    throw new ErroApi('O arquivo de dados desta pasta não é do Ideathon ou está corrompido.')
  }
  const cfg = j.configuracao && typeof j.configuracao === 'object' ? j.configuracao : configuracaoPadrao()
  // Versões antigas tinham pesos e 7 cenários; só PDF + vídeo e PPT + vídeo valem nota agora.
  const configuracao: Configuracao = {
    cenarios: limparCenarios(cfg.cenarios),
    rubricas: cfg.rubricas && typeof cfg.rubricas === 'object' ? cfg.rubricas : {},
  }
  if (problemaNaConfiguracao(configuracao)) configuracao.cenarios = configuracaoPadrao().cenarios
  // Dados da versão com Scratch/GitHub: os projetos ficam, sem anexos; as avaliações antigas recomeçam por parte.
  const projetos = (j.projetos as (Projeto & Record<string, unknown>)[]).map((p) => ({
    id: p.id, nomeProjeto: p.nomeProjeto, nomeEstudante: p.nomeEstudante, nre: p.nre ?? '', anoEscolar: p.anoEscolar ?? null,
    pdf: p.pdf ?? null, ppt: p.ppt ?? null, video: p.video ?? null, status: p.status, criadoPor: p.criadoPor, criadoEm: p.criadoEm,
  }))
  const avaliacoes = (j.avaliacoes as (Avaliacao & Record<string, unknown>)[]).map((a) => ({
    ...a, partes: a.partes && typeof a.partes === 'object' ? a.partes : {}, distribuicao: a.distribuicao ?? null,
  }))
  for (const a of avaliacoes) { delete (a as Record<string, unknown>).rubricaId; delete (a as Record<string, unknown>).notas }
  return { versao: 1, avaliador: typeof j.avaliador === 'string' ? j.avaliador.slice(0, 120) : '', projetos, avaliacoes, rubricas: j.rubricas, historico: j.historico, configuracao }
}

/** Fica só com os pontos das combinações válidas (PDF + vídeo e PPT + vídeo). */
function limparCenarios(bruto: unknown): Configuracao['cenarios'] {
  const fonte = bruto && typeof bruto === 'object' ? (bruto as Record<string, { pontos?: Partial<Record<Parte, unknown>> }>) : {}
  const r: Configuracao['cenarios'] = {}
  for (const ps of CENARIOS_VALIDOS) {
    const k = chaveCenario(ps)
    const pontos: Partial<Record<Parte, number>> = {}
    for (const p of ps) pontos[p] = Number(fonte[k]?.pontos?.[p] ?? configuracaoPadrao().cenarios[k].pontos[p])
    r[k] = { pontos }
  }
  return r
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

export async function obterConfiguracao() {
  return clone(db.configuracao)
}
export async function salvarConfiguracao(cfg: Configuracao) {
  const nova: Configuracao = { cenarios: limparCenarios(cfg.cenarios), rubricas: {} }
  for (const p of PARTES) {
    const id = cfg.rubricas?.[p]
    if (id && db.rubricas.some((r) => r.id === id)) nova.rubricas[p] = id
  }
  const problema = problemaNaConfiguracao(nova)
  if (problema) throw new ErroApi(problema)
  db.configuracao = nova
  await persistir()
  return clone(nova)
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
  ultimaNota: number | null
  /** Arquivos presentes, ex.: "PDF + PPT" */
  arquivos: string
}
function linhaProjeto(p: Projeto): ProjetoLinha {
  const avs = db.avaliacoes.filter((a) => a.projetoId === p.id).sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
  const ult = avs.find((a) => a.notaFinal !== null)
  const presentes = partesPresentes(p)
  return {
    ...clone(p),
    submetidoPor: nomeUsuario(p.criadoPor),
    avaliadoPor: nomeUsuario(ult?.revisadoPor ?? ult?.criadoPor ?? null),
    ultimaNota: ult?.notaFinal ?? null,
    arquivos: presentes.length ? presentes.map((x) => NOMES_CURTOS[x]).join(' + ') : 'Sem arquivos',
  }
}

export interface FiltroProjetos {
  busca?: string
  status?: StatusProjeto | ''
  /** Ano escolar como texto ("6"), ou '' para todos */
  ano?: string
  pagina?: number
  ordem?: Ordem
}
export async function listarProjetos(f: FiltroProjetos = {}): Promise<Pagina<ProjetoLinha>> {
  const q = normal(f.busca ?? '')
  let xs = db.projetos.filter(
    (p) =>
      (!q || normal(`${p.nomeProjeto} ${p.nomeEstudante} ${p.nre}`).includes(q)) &&
      (!f.status || p.status === f.status) &&
      (!f.ano || String(p.anoEscolar ?? '') === f.ano),
  ).map(linhaProjeto)
  xs = ordenar(xs, f.ordem ?? { campo: 'criadoEm', direcao: 'desc' }, (x, c) => (c === 'ultimaNota' ? x.ultimaNota ?? -1 : c === 'anoEscolar' ? x.anoEscolar ?? 0 : String((x as unknown as Record<string, unknown>)[c] ?? '')))
  return paginar(xs, f.pagina)
}
/** Anos escolares que aparecem nos projetos (para o filtro). */
export async function anosEscolares() {
  return [...new Set(db.projetos.map((p) => p.anoEscolar).filter((a): a is number => a !== null))].sort((a, b) => a - b)
}

export async function obterProjeto(id: string) {
  const p = db.projetos.find((x) => x.id === id)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const avaliacoes = db.avaliacoes
    .filter((a) => a.projetoId === id)
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    .map((a) => ({ ...clone(a), avaliador: nomeUsuario(a.revisadoPor ?? a.criadoPor) }))
  const presentes = partesPresentes(p)
  return { projeto: linhaProjeto(p), avaliacoes, pontos: pontosDoCenario(db.configuracao, presentes), motivo: motivoDaSituacao(presentes) }
}

export type ProjetoEntrada = Pick<Projeto, 'nomeProjeto' | 'nomeEstudante' | 'nre' | 'anoEscolar' | 'status'>

/** Mudanças nos arquivos pedidas no formulário: File novo, null para remover, undefined para manter. */
export interface AnexosEntrada {
  pdf?: File | null
  ppt?: File | null
  video?: { tipo: 'arquivo'; arquivo: File } | { tipo: 'link'; url: string } | null
}

/**
 * Projetos podem repetir o nome (mesmo tema) só se forem de estudantes diferentes.
 * Sem estudante informado (o cadastro pede só o nome), o nome não pode repetir.
 */
function duplicado(nomeProjeto: string, nomeEstudante: string, excetoId?: string) {
  return db.projetos.some((p) => p.id !== excetoId && normal(p.nomeProjeto.trim()) === normal(nomeProjeto.trim()) && normal(p.nomeEstudante.trim()) === normal(nomeEstudante.trim()))
}

const STATUS: StatusProjeto[] = ['pendente', 'em_avaliacao', 'aguardando_revisao', 'revisado', 'rejeitado']
export const EXT_VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv']

/**
 * Validação "de servidor" do projeto: escolhe campo a campo (nada de gravar o
 * objeto recebido inteiro, que permitiria injetar criadoPor, id etc.).
 */
function validarProjeto(e: ProjetoEntrada): ProjetoEntrada {
  const ano = e.anoEscolar === null || e.anoEscolar === undefined || String(e.anoEscolar) === '' ? null : Number(e.anoEscolar)
  const v: ProjetoEntrada = {
    nomeProjeto: textoLimpo(e.nomeProjeto, 150),
    nomeEstudante: textoLimpo(e.nomeEstudante, 150),
    nre: textoLimpo(e.nre, 80),
    anoEscolar: ano,
    status: e.status,
  }
  if (!v.nomeProjeto) throw new ErroApi('Preencha o nome do projeto.')
  if (ano !== null && !(Number.isInteger(ano) && ano >= 1 && ano <= 12)) throw new ErroApi('Ano escolar inválido.')
  if (!STATUS.includes(v.status)) throw new ErroApi('Status inválido.')
  return v
}

/** Link de vídeo: só https, sem usuário/senha na URL. */
export function linkVideoValido(bruto: string): boolean {
  let u: URL
  try { u = new URL(bruto.trim()) } catch { return false }
  return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')
}

/** Copia PDF/PPT para a pasta de dados e grava a referência do vídeo. */
async function aplicarAnexos(p: Projeto, anexos: AnexosEntrada, onProgresso?: (txt: string) => void) {
  for (const parte of ['pdf', 'ppt'] as const) {
    const a = anexos[parte]
    if (a === undefined) continue
    if (a === null) { await ponte.excluirAnexo(p.id, parte).catch(() => {}); p[parte] = null; continue }
    const caminho = ponte.caminhoDoArquivo(a)
    if (!caminho) throw new ErroApi('Não consegui ler o caminho do arquivo. Escolha o arquivo de novo.')
    onProgresso?.(`Copiando ${NOMES_PARTE[parte]}…`)
    try {
      const r = await ponte.copiarAnexo(p.id, parte, caminho)
      p[parte] = { nome: textoLimpo(r.nome, 200), ext: r.ext, tamanho: r.tamanho, em: agora() } satisfies AnexoArquivo
    } catch (e) { throw new ErroApi(e instanceof Error ? e.message : `Não consegui copiar o arquivo ${DA_PARTE[parte]}.`) }
  }
  const v = anexos.video
  if (v === undefined) return
  if (v === null) { p.video = null; return }
  if (v.tipo === 'link') {
    if (!linkVideoValido(v.url)) throw new ErroApi('Use um link https, como https://youtu.be/… ou https://drive.google.com/…')
    p.video = { tipo: 'link', endereco: new URL(v.url.trim()).href, nome: '', em: agora() } satisfies VideoRef
  } else {
    const caminho = ponte.caminhoDoArquivo(v.arquivo)
    const ext = v.arquivo.name.split('.').pop()?.toLowerCase() ?? ''
    if (!EXT_VIDEO.includes(ext)) throw new ErroApi(`Formato de vídeo não aceito. Use ${EXT_VIDEO.map((e) => `.${e}`).join(', ')}.`)
    if (!caminho) throw new ErroApi('Não consegui ler o caminho do vídeo. Escolha o arquivo de novo.')
    p.video = { tipo: 'arquivo', endereco: caminho, nome: textoLimpo(v.arquivo.name, 200), em: agora() } satisfies VideoRef
  }
}

/** PDF e PPT juntos não são aceitos: confere como ficarão os arquivos antes de copiar qualquer coisa. */
function conferirPdfEPpt(atual: Pick<Projeto, 'pdf' | 'ppt'> | null, anexos: AnexosEntrada) {
  const fica = (x: 'pdf' | 'ppt') => (anexos[x] === undefined ? !!atual?.[x] : !!anexos[x])
  if (fica('pdf') && fica('ppt')) throw new ErroApi('Envie o PDF ou o PPT, não os dois. Remova um deles antes de salvar.')
}

/**
 * Depois de mudar os arquivos de um projeto já em avaliação:
 * - ficou com um arquivo só (ou nenhum): a avaliação é rejeitada pelo programa;
 * - voltou a ter PDF ou PPT + vídeo depois de rejeitada pelo programa: volta para correção;
 * - trocou entre PDF + vídeo e PPT + vídeo: a nota já dada segue os pontos da nova combinação.
 */
function ajustarAvaliacaoAosArquivos(av: Avaliacao, p: Projeto, antes: string) {
  const presentes = partesPresentes(p)
  const situacao = situacaoDosArquivos(presentes)
  if (situacao !== 'valido') {
    if (av.rejeitadoAutomatico) return
    av.rejeitadoAutomatico = true
    av.status = 'rejeitado'
    av.notaFinal = null
    av.distribuicao = null
    if (av.desempate) manterDesempate(av, null)
    av.atualizadoEm = agora()
    p.status = 'rejeitado'
    db.historico.push({ id: novoId('h'), avaliacaoId: av.id, usuarioId: autor(), acao: 'rejeitada', modelo: null, nota: null, observacao: motivoDaSituacao(presentes) ?? '', em: agora() })
    return
  }
  if (av.rejeitadoAutomatico) {
    av.rejeitadoAutomatico = false
    av.status = 'em_avaliacao'
    p.status = 'em_avaliacao'
    av.atualizadoEm = agora()
    return
  }
  if (av.notaFinal !== null && antes !== chaveCenario(presentes)) recalcularNota(av, p)
}

export async function salvarProjeto(dados: ProjetoEntrada, anexos: AnexosEntrada, id?: string, onProgresso?: (txt: string) => void) {
  const u = autor()
  const entrada = validarProjeto(dados)
  if (duplicado(entrada.nomeProjeto, entrada.nomeEstudante, id)) {
    throw new ErroApi(entrada.nomeEstudante
      ? `Já existe o projeto "${entrada.nomeProjeto}" de ${entrada.nomeEstudante}. Projetos com o mesmo nome precisam ser de estudantes diferentes.`
      : `Já existe um projeto chamado "${entrada.nomeProjeto}". Use outro nome.`)
  }
  if (id) {
    const p = db.projetos.find((x) => x.id === id)
    if (!p) throw new ErroApi('Projeto não encontrado.')
    conferirPdfEPpt(p, anexos)
    Object.assign(p, entrada)
    const antes = chaveCenario(partesPresentes(p))
    await aplicarAnexos(p, anexos, onProgresso)
    const av = db.avaliacoes.find((a) => a.projetoId === p.id)
    if (av) {
      av.status = p.status
      ajustarAvaliacaoAosArquivos(av, p, antes)
      av.status = av.rejeitadoAutomatico ? 'rejeitado' : av.status
      p.status = av.status
    }
    await persistir()
    return clone(p)
  }
  conferirPdfEPpt(null, anexos)
  const p: Projeto = { ...entrada, id: novoId('p'), pdf: null, ppt: null, video: null, criadoPor: u, criadoEm: agora() }
  await aplicarAnexos(p, anexos, onProgresso)
  db.projetos.unshift(p)
  await persistir()
  return clone(p)
}

/** Recalcula a nota com as notas já dadas, nos pontos do cenário atual (parte sem correção conta 0). */
function recalcularNota(a: Avaliacao, p: Projeto) {
  const presentes = partesPresentes(p)
  const pontos = pontosDoCenario(db.configuracao, presentes)
  const calculo = presentes.flatMap((parte) => {
    const pa = a.partes[parte]
    const r = pa && db.rubricas.find((x) => x.id === pa.rubricaId)
    return pa && r ? [{ parte, rubrica: r, notas: pa.notas }] : []
  })
  a.distribuicao = pontos
  a.notaFinal = presentes.length ? manterDesempate(a, calcularNotaFinal(calculo, pontos).total) : null
  a.atualizadoEm = agora()
}

/** Abre o PDF, a apresentação ou o vídeo no programa padrão do Windows. */
export async function abrirAnexo(p: Pick<Projeto, 'id' | 'video'>, parte: Parte) {
  if (parte === 'video') {
    if (!p.video) throw new ErroApi('Este projeto não tem vídeo.')
    if (p.video.tipo === 'link') { window.open(p.video.endereco, '_blank', 'noopener'); return }
    await ponte.abrirVideo(p.video.endereco)
    return
  }
  await ponte.abrirAnexo(p.id, parte)
}

export async function mostrarAnexo(projetoId: string, parte: 'pdf' | 'ppt') {
  await ponte.mostrarAnexo(projetoId, parte)
}

export async function excluirProjeto(id: string) {
  const avs = db.avaliacoes.filter((a) => a.projetoId === id).map((a) => a.id)
  db.projetos = db.projetos.filter((p) => p.id !== id)
  db.avaliacoes = db.avaliacoes.filter((a) => a.projetoId !== id)
  db.historico = db.historico.filter((h) => !avs.includes(h.avaliacaoId))
  await persistir()
  await ponte.excluirAnexosDoProjeto(id).catch(() => {})
}

/* ---------------- Avaliações ---------------- */

export interface AvaliacaoLinha extends Avaliacao {
  projetoNome: string
  estudante: string
  anoEscolar: number | null
  arquivos: string
  avaliador: string
}
function linhaAvaliacao(a: Avaliacao): AvaliacaoLinha {
  const p = db.projetos.find((x) => x.id === a.projetoId)
  return {
    ...clone(a),
    projetoNome: p?.nomeProjeto ?? '—',
    estudante: p?.nomeEstudante ?? '',
    anoEscolar: p?.anoEscolar ?? null,
    arquivos: p ? linhaProjeto(p).arquivos : '—',
    avaliador: nomeUsuario(a.revisadoPor ?? a.criadoPor),
  }
}
export interface FiltroAvaliacoes {
  busca?: string
  status?: StatusAvaliacao | ''
  ano?: string
  pagina?: number
  ordem?: Ordem
}
function filtrarAvaliacoes(f: FiltroAvaliacoes) {
  const q = normal(f.busca ?? '')
  const xs = db.avaliacoes.map(linhaAvaliacao).filter(
    (a) =>
      (!q || normal(`${a.projetoNome} ${a.estudante}`).includes(q)) &&
      (!f.status || a.status === f.status) &&
      (!f.ano || String(a.anoEscolar ?? '') === f.ano),
  )
  return ordenar(xs, f.ordem ?? { campo: 'atualizadoEm', direcao: 'desc' }, (x, c) => (c === 'notaFinal' ? x.notaFinal ?? -1 : String((x as unknown as Record<string, unknown>)[c] ?? '')))
}
export async function listarAvaliacoes(f: FiltroAvaliacoes = {}) {
  return paginar(filtrarAvaliacoes(f), f.pagina)
}

/** CSV para planilha: pontos de cada parte, nota final e situação. */
export async function exportarCsv(f: FiltroAvaliacoes) {
  const xs = filtrarAvaliacoes(f)
  const esc = celulaCsv
  const cab = ['Projeto', 'Estudante', 'NRE', 'Ano', 'Arquivos', 'PDF', 'PPT', 'Vídeo', 'Nota final', 'Status', 'Avaliador', 'Critério desempate']
  const linhas = xs.map((a) => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    const partes = notaPorParte(a)
    const pts = (k: Parte) => (partes[k] === undefined ? '' : fmtPontos(partes[k]!))
    return [
      a.projetoNome, a.estudante, p?.nre ?? '', a.anoEscolar ?? '', a.arquivos, pts('pdf'), pts('ppt'), pts('video'),
      a.notaFinal === null ? '' : fmtPontos(a.notaFinal), a.status, a.avaliador, a.desempate ? textoDoDesempate(a.desempate) : '',
    ].map(esc).join(';')
  })
  return '﻿' + [cab.map(esc).join(';'), ...linhas].join('\n')
}

/** Uma linha do relatório em PDF: o projeto, a nota (total e por parte) e o resumo da avaliação. */
export interface LinhaRelatorio {
  projetoNome: string
  estudante: string
  anoEscolar: number | null
  nre: string
  status: StatusAvaliacao
  notaFinal: number | null
  resumo: string
  revisadoHumanamente: boolean
  avaliador: string
  atualizadoEm: string
  partes: { parte: Parte; pontos: number; maximo: number }[]
}

/** Avaliações do filtro atual para o relatório em PDF, da maior para a menor nota (sem nota no fim). */
export async function dadosRelatorio(f: FiltroAvaliacoes): Promise<LinhaRelatorio[]> {
  const linhas = filtrarAvaliacoes(f).map((a): LinhaRelatorio => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    const porParte = notaPorParte(a)
    return {
      projetoNome: a.projetoNome, estudante: a.estudante, anoEscolar: a.anoEscolar, nre: p?.nre ?? '',
      status: a.status, notaFinal: a.notaFinal, resumo: a.resumo.trim(), revisadoHumanamente: a.revisadoHumanamente,
      avaliador: a.avaliador, atualizadoEm: a.atualizadoEm,
      partes: (PARTES.filter((k) => porParte[k] !== undefined)).map((k) => ({ parte: k, pontos: porParte[k]!, maximo: a.distribuicao?.[k] ?? 0 })),
    }
  })
  return linhas.sort((x, y) => (y.notaFinal ?? -1) - (x.notaFinal ?? -1) || x.projetoNome.localeCompare(y.projetoNome, 'pt-BR'))
}

/** Pontos de cada parte segundo o último salvamento. */
function notaPorParte(a: Avaliacao): Partial<Record<Parte, number>> {
  if (!a.distribuicao) return {}
  const ps = (Object.keys(a.distribuicao) as Parte[]).flatMap((parte) => {
    const pa = a.partes[parte]
    const r = pa && db.rubricas.find((x) => x.id === pa.rubricaId)
    return pa && r ? [{ parte, rubrica: r, notas: pa.notas }] : []
  })
  const res = calcularNotaFinal(ps, a.distribuicao)
  return Object.fromEntries(res.porParte.map((x) => [x.parte, x.pontos]))
}

function notasVazias(r: Rubrica): NotaCriterio[] {
  return r.criterios.map((c) => ({ criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }))
}

/**
 * Garante uma parte na avaliação para cada arquivo presente no projeto, com a
 * rubrica configurada para ela. Parte já corrigida mantém a sua rubrica.
 */
function prepararPartes(a: Avaliacao, p: Projeto) {
  for (const parte of partesPresentes(p)) {
    const atual = a.partes[parte]
    if (atual && db.rubricas.some((r) => r.id === atual.rubricaId)) continue
    const rid = db.configuracao.rubricas[parte]
    const r = rid && db.rubricas.find((x) => x.id === rid)
    if (!r) throw new ErroApi(`Escolha em Configurações a rubrica ${DA_PARTE[parte]} antes de avaliar.`)
    a.partes[parte] = { rubricaId: r.id, notas: notasVazias(r) }
  }
}

export async function obterAvaliacao(id: string) {
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const projeto = db.projetos.find((p) => p.id === a.projetoId)
  if (!projeto) throw new ErroApi('Projeto não encontrado.')
  const presentes = partesPresentes(projeto)
  const motivo = motivoDaSituacao(presentes)
  // Combinação que não vale nota: a tela mostra o motivo no lugar da correção.
  if (motivo) return { avaliacao: linhaAvaliacao(clone(a)), projeto: clone(projeto), partes: [] as { parte: Parte; rubrica: Rubrica; notas: NotaCriterio[] }[], pontos: {} as Partial<Record<Parte, number>>, motivo }
  const copia = clone(a)
  prepararPartes(copia, projeto)
  const partes = presentes.map((parte) => {
    const pa = copia.partes[parte]!
    return { parte, rubrica: clone(db.rubricas.find((r) => r.id === pa.rubricaId)!), notas: pa.notas }
  })
  return { avaliacao: linhaAvaliacao(copia), projeto: clone(projeto), partes, pontos: pontosDoCenario(db.configuracao, presentes), motivo: null as string | null }
}

export async function criarAvaliacao(projetoId: string) {
  const u = autor()
  const p = db.projetos.find((x) => x.id === projetoId)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const existente = db.avaliacoes.find((a) => a.projetoId === projetoId)
  if (existente) throw new ErroApi('Este projeto já tem avaliação. Cada projeto tem uma só.')
  const presentes = partesPresentes(p)
  const situacao = situacaoDosArquivos(presentes)
  const motivo = motivoDaSituacao(presentes)
  // Sem arquivos ou com PDF e PPT juntos: falta arrumar o projeto antes.
  if (situacao === 'vazio' || situacao === 'pdf_e_ppt') throw new ErroApi(motivo ?? 'Arquivos inválidos.')
  const rejeitado = situacao === 'rejeitado'
  const a: Avaliacao = {
    id: novoId('a'), projetoId, status: rejeitado ? 'rejeitado' : 'em_avaliacao', notaFinal: null, resumo: rejeitado ? motivo ?? '' : '', revisadoHumanamente: false,
    partes: {}, distribuicao: null, criadoPor: u, revisadoPor: null, criadoEm: agora(), atualizadoEm: agora(),
    ...(rejeitado ? { rejeitadoAutomatico: true } : {}),
  }
  if (!rejeitado) prepararPartes(a, p)
  db.avaliacoes.push(a)
  p.status = a.status
  db.historico.push({ id: novoId('h'), avaliacaoId: a.id, usuarioId: u, acao: 'criada', modelo: null, nota: null, observacao: '', em: agora() })
  if (rejeitado) db.historico.push({ id: novoId('h'), avaliacaoId: a.id, usuarioId: u, acao: 'rejeitada', modelo: null, nota: null, observacao: motivo ?? '', em: agora() })
  await persistir()
  return { id: a.id, rejeitado, motivo: rejeitado ? motivo : null }
}

export type Situacao = 'aguardando_revisao' | 'revisado' | 'rejeitado'
export interface RevisaoEntrada {
  partes: Partial<Record<Parte, NotaCriterio[]>>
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
  const p = db.projetos.find((x) => x.id === a.projetoId)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  if (!SITUACOES.includes(e.situacao)) throw new ErroApi('Situação inválida.')
  const presentes = partesPresentes(p)
  const motivo = motivoDaSituacao(presentes)
  if (motivo) throw new ErroApi(motivo)
  prepararPartes(a, p)
  const partes: Partial<Record<Parte, ParteAvaliacao>> = { ...a.partes }
  const calculo: { parte: Parte; rubrica: Rubrica; notas: NotaCriterio[] }[] = []
  for (const parte of presentes) {
    const pa = a.partes[parte]!
    const r = db.rubricas.find((x) => x.id === pa.rubricaId)!
    const notas = e.partes[parte] ? validarNotas(r, e.partes[parte]!) : pa.notas
    partes[parte] = { rubricaId: r.id, notas }
    calculo.push({ parte, rubrica: r, notas })
  }
  const pontos = pontosDoCenario(db.configuracao, presentes)
  const nota = calcularNotaFinal(calculo, pontos)
  const humano = e.situacao !== 'aguardando_revisao'
  Object.assign(a, {
    partes, distribuicao: pontos, resumo: textoLimpo(e.resumo, 8000), status: e.situacao, revisadoHumanamente: humano,
    revisadoPor: humano ? u : a.revisadoPor, atualizadoEm: agora(),
  })
  a.notaFinal = manterDesempate(a, nota.total)
  p.status = e.situacao
  db.historico.push({ id: novoId('h'), avaliacaoId: id, usuarioId: u, acao: 'revisao_manual', modelo: null, nota: nota.total, observacao: textoLimpo(e.observacao, 2000), em: agora() })
  await persistir()
  return nota
}

/** A IA está pronta para uso: plano Claude (Claude Code) escolhido, ou chave de API cadastrada. */
export async function iaDisponivel() {
  return (await ponte.iaModo()) === 'claude-code' || (await ponte.iaTemChave())
}

export interface IaCriterio { criterioId: string; nivel: number | null; itensAtendidos: string[]; zerado: boolean; notaDesempate: number | null; justificativa: string; momentos?: { tempo: string; descricao: string }[] }

/** No vídeo, a IA aponta os momentos (MM:SS) que sustentam a nota: entram na justificativa, uma linha cada. */
function comMomentos(justificativa: string, momentos: unknown) {
  if (!Array.isArray(momentos)) return justificativa
  const linhas = momentos
    .filter((m): m is { tempo: string; descricao: string } => !!m && typeof m.tempo === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(m.tempo.trim()))
    .slice(0, 6)
    .map((m) => `• ${m.tempo.trim()} — ${String(m.descricao ?? '').trim()}`)
  return linhas.length ? `${justificativa.trim()}\n\nNo vídeo:\n${linhas.join('\n')}` : justificativa
}

/**
 * Correção automática de uma parte (PDF ou apresentação) com a IA (Claude),
 * usando a chave cadastrada em Configurações. O processo principal lê o
 * arquivo da pasta de dados e manda para a IA junto com a rubrica da parte.
 * A resposta é conferida aqui contra a rubrica antes de virar sugestão na tela.
 * O vídeo vai para o Gemini (chave própria, em Configurações), que devolve também os momentos do vídeo usados como evidência.
 */
export async function avaliarComIA(id: string, parte: Parte): Promise<{ notas: NotaCriterio[]; resumo: string }> {
  const u = autor()
  if (!PARTES_COM_IA.includes(parte)) throw new ErroApi('Esta parte não pode ser avaliada pela IA.')
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const p = db.projetos.find((x) => x.id === a.projetoId)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  if (!p[parte]) throw new ErroApi(`Este projeto não tem ${NOMES_PARTE[parte]}.`)
  const motivo = motivoDaSituacao(partesPresentes(p))
  if (motivo) throw new ErroApi(motivo)
  prepararPartes(a, p)
  const r = db.rubricas.find((x) => x.id === a.partes[parte]!.rubricaId)!
  let resposta: { dados: unknown; modelo: string }
  if (parte === 'video') {
    // O vídeo vai para o Gemini, que entende imagem e áudio juntos
    if (!(await ponte.iaChavesGemini()).length) throw new ErroApi('Cadastre uma chave do Gemini em Configurações para a IA avaliar o vídeo.')
    resposta = await ponte.iaAvaliarVideo({
      rubrica: r, desempateMaximo: DESEMPATE_MAXIMO,
      projeto: { nomeProjeto: p.nomeProjeto, anoEscolar: p.anoEscolar },
      video: { tipo: p.video!.tipo, endereco: p.video!.endereco },
    })
  } else {
    if (!(await iaDisponivel())) throw new ErroApi('Cadastre sua chave da IA em Configurações para usar a correção automática, ou escolha usar o plano Claude (Claude Code).')
    resposta = await ponte.iaAvaliar({
      parte, rubrica: r, desempateMaximo: DESEMPATE_MAXIMO,
      projeto: { id: p.id, nomeProjeto: p.nomeProjeto, anoEscolar: p.anoEscolar },
    })
  }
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
      justificativa: comMomentos(String(ia.justificativa ?? ''), ia.momentos),
    }
  })
  const notas = validarNotas(r, brutas)
  const n = calcularNota(r, notas)
  db.historico.push({ id: novoId('h'), avaliacaoId: id, parte, usuarioId: u, acao: 'ia', modelo: textoLimpo(resposta.modelo, 80), nota: n.total, observacao: `Sugestão da IA ${NA_PARTE[parte]} (nota na rubrica: ${fmtPontos(n.total)} de ${fmtPontos(n.maximoTotal)}).`, em: agora() })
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
/** A pessoa já salvou esta avaliação na tela de correção, com todos os critérios preenchidos. */
function jaRevisadaPorPessoa(a: Avaliacao, p: Projeto) {
  if (a.revisadoHumanamente) return true
  if (!db.historico.some((h) => h.avaliacaoId === a.id && h.acao === 'revisao_manual')) return false
  try {
    const copia = clone(a)
    prepararPartes(copia, p)
    const calculo = partesPresentes(p).map((parte) => {
      const pa = copia.partes[parte]!
      return { parte, rubrica: db.rubricas.find((r) => r.id === pa.rubricaId)!, notas: pa.notas }
    })
    return calcularNotaFinal(calculo, pontosDoCenario(db.configuracao, partesPresentes(p))).pendentes === 0
  } catch { return false }
}

/**
 * Próximo projeto a corrigir depois de "Salvar e próxima", na ordem de cadastro, a partir do atual.
 * Conta como pendente: avaliação em avaliação ou aguardando revisão que ninguém terminou de revisar,
 * e projeto ainda sem avaliação com arquivos válidos (a avaliação é criada aqui, como em "Corrigir").
 * Pula o que a pessoa já revisou, mesmo que tenha salvo como "Aguardando revisão".
 */
export async function proximaPendente(excetoId: string) {
  const atual = db.avaliacoes.find((x) => x.id === excetoId)
  const projetos = [...db.projetos].sort((x, y) => x.criadoEm.localeCompare(y.criadoEm) || x.id.localeCompare(y.id))
  const i = projetos.findIndex((p) => p.id === atual?.projetoId)
  const ordem = i < 0 ? projetos : [...projetos.slice(i + 1), ...projetos.slice(0, i)]
  for (const p of ordem) {
    const a = db.avaliacoes.find((x) => x.projetoId === p.id)
    if (a) {
      if (a.id === excetoId || (a.status !== 'em_avaliacao' && a.status !== 'aguardando_revisao')) continue
      if (jaRevisadaPorPessoa(a, p)) continue
      return a.id
    }
    if (situacaoDosArquivos(partesPresentes(p)) !== 'valido') continue
    const nova = await criarAvaliacao(p.id).catch(() => null)
    if (nova && !nova.rejeitado) return nova.id
  }
  return null
}

/* ---------------- Rubricas ---------------- */

export async function listarRubricas() {
  return db.rubricas.map((r) => ({
    ...clone(r),
    totalCriterios: r.criterios.length,
    /** Partes em que a rubrica está configurada (ex.: ["pdf"]) */
    partes: PARTES.filter((p) => db.configuracao.rubricas[p] === r.id),
    emUso: db.avaliacoes.filter((a) => Object.values(a.partes).some((pa) => pa?.rubricaId === r.id)).length,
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
  if (db.avaliacoes.some((a) => Object.values(a.partes).some((pa) => pa?.rubricaId === id))) throw new ErroApi('Há avaliações usando esta rubrica. Ela não pode ser excluída.')
  db.rubricas = db.rubricas.filter((r) => r.id !== id)
  for (const p of PARTES) if (db.configuracao.rubricas[p] === id) delete db.configuracao.rubricas[p]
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
  if (!(await iaDisponivel())) throw new ErroApi('Cadastre sua chave da IA em Configurações para importar com IA, ou escolha usar o plano Claude (Claude Code).')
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

/* ---------------- Adicionar pasta de projetos ---------------- */

/**
 * O que acontece com cada subpasta ao adicionar uma pasta de projetos:
 * - cadastrar: PDF + vídeo ou PPT + vídeo;
 * - rejeitar: só PDF, só PPT ou só vídeo (cadastrado e rejeitado automaticamente);
 * - ignorar: não dá para cadastrar sem alguém arrumar a pasta (o motivo diz o quê).
 */
export interface PlanoSubpasta {
  nome: string
  acao: 'cadastrar' | 'rejeitar' | 'ignorar'
  motivo: string
  pdf?: ArquivoNaPasta
  ppt?: ArquivoNaPasta
  video?: ArquivoNaPasta
}

const listaNomes = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] ?? '')

/** Decide, para cada subpasta, se vira projeto, projeto rejeitado ou se fica de fora. */
export function planejarPastaDeProjetos(l: LeituraPastaProjetos): PlanoSubpasta[] {
  const vistos = new Set(db.projetos.map((p) => normal(p.nomeProjeto.trim())))
  return l.projetos.map((s) => {
    const nome = textoLimpo(s.nome, 150)
    const ignorar = (motivo: string): PlanoSubpasta => ({ nome: nome || s.nome, acao: 'ignorar', motivo })
    if (!nome) return ignorar('Nome de pasta inválido.')
    if (vistos.has(normal(nome))) return ignorar('Já existe um projeto com esse nome.')
    const repetidos = ([['pdf', 'PDFs'], ['ppt', 'apresentações'], ['video', 'vídeos']] as const).filter(([k]) => s[k].length > 1).map(([, r]) => r)
    if (repetidos.length) return ignorar(`Tem mais de um arquivo do mesmo tipo (${listaNomes(repetidos)}). Deixe só um de cada.`)
    const [pdf] = s.pdf, [ppt] = s.ppt, [video] = s.video
    if (s.pptAntigo.length && !ppt) return ignorar('A apresentação é um .ppt antigo, que não é aceito. No PowerPoint, salve como .pptx.')
    if (pdf && ppt) return ignorar('Tem PDF e PPT. Só um dos dois é aceito: deixe o PDF ou o PPT, junto com o vídeo.')
    if (!pdf && !ppt && !video) return ignorar('Não tem PDF, apresentação (.pptx ou .odp) nem vídeo.')
    vistos.add(normal(nome))
    const arquivos = { ...(pdf && { pdf }), ...(ppt && { ppt }), ...(video && { video }) }
    if (video && (pdf || ppt)) return { nome, acao: 'cadastrar', motivo: pdf ? 'PDF + vídeo' : 'PPT + vídeo', ...arquivos }
    return { nome, acao: 'rejeitar', motivo: `Só ${video ? 'o vídeo' : pdf ? 'o PDF' : 'o PPT'}: o projeto é rejeitado automaticamente.`, ...arquivos }
  })
}

export interface ResultadoPasta { cadastrados: number; rejeitados: number; falhas: { nome: string; erro: string }[] }

/**
 * Cadastra as subpastas planejadas: um projeto por pasta, só com o nome.
 * PDF e PPT são copiados para a pasta de dados; o vídeo fica onde está (guardamos o caminho).
 * Projeto com um arquivo só já nasce com a avaliação rejeitada automaticamente.
 */
export async function cadastrarPastaDeProjetos(planos: PlanoSubpasta[], onProgresso?: (feitos: number, total: number, nome: string) => void): Promise<ResultadoPasta> {
  const u = autor()
  const fila = planos.filter((x) => x.acao !== 'ignorar')
  const r: ResultadoPasta = { cadastrados: 0, rejeitados: 0, falhas: [] }
  for (const [i, pl] of fila.entries()) {
    onProgresso?.(i, fila.length, pl.nome)
    // Revalida: o plano vem da tela.
    const nome = textoLimpo(pl.nome, 150)
    if (!nome || db.projetos.some((p) => normal(p.nomeProjeto.trim()) === normal(nome))) { r.falhas.push({ nome: pl.nome, erro: 'Já existe um projeto com esse nome.' }); continue }
    const p: Projeto = { id: novoId('p'), nomeProjeto: nome, nomeEstudante: '', nre: '', anoEscolar: null, pdf: null, ppt: null, video: null, status: 'pendente', criadoPor: u, criadoEm: agora() }
    try {
      for (const parte of ['pdf', 'ppt'] as const) {
        const a = pl[parte]
        if (!a) continue
        const c = await ponte.copiarAnexo(p.id, parte, a.caminho)
        p[parte] = { nome: textoLimpo(c.nome, 200), ext: c.ext, tamanho: c.tamanho, em: agora() } satisfies AnexoArquivo
      }
      if (pl.video) {
        const ext = pl.video.nome.split('.').pop()?.toLowerCase() ?? ''
        if (!EXT_VIDEO.includes(ext)) throw new ErroApi('Formato de vídeo não aceito.')
        p.video = { tipo: 'arquivo', endereco: pl.video.caminho, nome: textoLimpo(pl.video.nome, 200), em: agora() } satisfies VideoRef
      }
    } catch (e) {
      await ponte.excluirAnexosDoProjeto(p.id).catch(() => {})
      r.falhas.push({ nome, erro: e instanceof Error ? e.message : 'Não consegui copiar os arquivos.' })
      continue
    }
    db.projetos.unshift(p)
    if (situacaoDosArquivos(partesPresentes(p)) === 'rejeitado') {
      await criarAvaliacao(p.id) // rejeita automaticamente e registra no histórico
      r.rejeitados++
    } else {
      await persistir()
      r.cadastrados++
    }
  }
  onProgresso?.(fila.length, fila.length, '')
  return r
}

/* ---------------- Ranking e desempate ---------------- */

const r2 = (n: number) => Math.round(n * 100) / 100
const ordinal = (n: number) => `${n}º`

/** "Critério desempate" como aparece no relatório final e no CSV. */
export function textoDoDesempate(d: Desempate) {
  const ajuste = d.ajuste === 0 ? 'nota mantida' : `ajuste de ${fmtPontos(d.ajuste)}, de ${fmtPontos(d.notaBase)} para ${fmtPontos(r2(d.notaBase + d.ajuste))}`
  return `${ordinal(d.posicao)} de ${d.empatados} projetos empatados com ${fmtPontos(d.notaEmpate)} (${ajuste}). ${d.criterio}`
}

/** Parágrafo "Critério desempate: …" que vai no fim do Resumo da avaliação. */
const ROTULO_DESEMPATE = 'Critério desempate:'
const paragrafoDesempate = (d: Desempate) => `${ROTULO_DESEMPATE} ${textoDoDesempate(d).replace(/\s+/g, ' ').trim()}`
/** Tira do resumo o parágrafo de critério de desempate (se houver). */
export const resumoSemDesempate = (resumo: string) => resumo.replace(/(^|\n\n)Critério desempate:[^\n]*(?=\n\n|$)/g, '').trim()
const resumoComDesempate = (resumo: string, d: Desempate) => [resumoSemDesempate(resumo), paragrafoDesempate(d)].filter(Boolean).join('\n\n')

/**
 * O desempate só vale enquanto a nota da rubrica e a situação "Revisado" não mudam.
 * Recebe a nota recém-calculada e devolve a nota final a gravar (com o ajuste, se ainda valer).
 */
function manterDesempate(a: Avaliacao, total: number | null): number | null {
  const d = a.desempate
  if (!d) return total
  if (total !== null && a.status === 'revisado' && Math.abs(d.notaBase - total) < 0.001) {
    a.resumo = textoLimpo(resumoComDesempate(a.resumo, d), 10000)
    return r2(total + d.ajuste)
  }
  delete a.desempate
  a.resumo = resumoSemDesempate(a.resumo)
  const motivo = a.status !== 'revisado' ? 'a avaliação deixou de estar como Revisado' : `a nota mudou de ${fmtPontos(d.notaBase)} para ${fmtPontos(total ?? 0)}`
  db.historico.push({ id: novoId('h'), avaliacaoId: a.id, usuarioId: autor(), acao: 'desempate', modelo: null, nota: total, observacao: `Desempate desfeito: ${motivo}. Confira o ranking de novo.`, em: agora() })
  return total
}

export interface LinhaRanking {
  avaliacaoId: string
  projetoId: string
  projetoNome: string
  estudante: string
  anoEscolar: number | null
  nota: number
  /** Posição no ranking; projetos empatados dividem a mesma posição. */
  posicao: number
  /** Id do grupo de empate (a nota), ou null se não está empatado. */
  empate: string | null
  desempate: Desempate | null
}
export interface GrupoEmpate { id: string; nota: number; posicao: number; avaliacaoIds: string[] }

const chaveNota = (n: number) => r2(n).toFixed(2)

/** Avaliações que entram no ranking: revisadas, com nota. */
const doRanking = () => db.avaliacoes.filter((a) => a.status === 'revisado' && a.notaFinal !== null)

/** Ranking dos projetos revisados (opcionalmente de um ano escolar), com os grupos de empate. */
export async function obterRanking(f: { ano?: string } = {}) {
  const linhas = doRanking().flatMap((a) => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    if (!p || (f.ano && String(p.anoEscolar ?? '') !== f.ano)) return []
    return [{ a, p }]
  }).sort((x, y) => y.a.notaFinal! - x.a.notaFinal! || x.p.nomeProjeto.localeCompare(y.p.nomeProjeto, 'pt-BR'))
  const porNota = new Map<string, string[]>()
  for (const { a } of linhas) porNota.set(chaveNota(a.notaFinal!), [...(porNota.get(chaveNota(a.notaFinal!)) ?? []), a.id])
  const grupos: GrupoEmpate[] = []
  const resultado: LinhaRanking[] = linhas.map(({ a, p }) => {
    const k = chaveNota(a.notaFinal!)
    const empatados = porNota.get(k)!
    const posicao = linhas.findIndex((x) => chaveNota(x.a.notaFinal!) === k) + 1
    if (empatados.length > 1 && empatados[0] === a.id) grupos.push({ id: k, nota: r2(a.notaFinal!), posicao, avaliacaoIds: empatados })
    return {
      avaliacaoId: a.id, projetoId: p.id, projetoNome: p.nomeProjeto, estudante: p.nomeEstudante, anoEscolar: p.anoEscolar,
      nota: a.notaFinal!, posicao, empate: empatados.length > 1 ? k : null, desempate: a.desempate ? clone(a.desempate) : null,
    }
  })
  const fora = db.avaliacoes.filter((a) => a.status === 'em_avaliacao' || a.status === 'aguardando_revisao').filter((a) => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    return !f.ano || String(p?.anoEscolar ?? '') === f.ano
  }).length
  return { linhas: resultado, grupos, naoRevisadas: fora }
}

/** Confere que as avaliações formam um grupo de empate válido e devolve-as com o projeto. */
function grupoValido(ids: string[]) {
  if (!Array.isArray(ids) || ids.length < 2) throw new ErroApi('Escolha pelo menos dois projetos empatados.')
  if (ids.length > 30) throw new ErroApi('Desempate no máximo 30 projetos de uma vez.')
  if (new Set(ids).size !== ids.length) throw new ErroApi('Projeto repetido no desempate.')
  const itens = ids.map((id) => {
    const a = db.avaliacoes.find((x) => x.id === id)
    const p = a && db.projetos.find((x) => x.id === a.projetoId)
    if (!a || !p) throw new ErroApi('Avaliação não encontrada.')
    if (a.status !== 'revisado' || a.notaFinal === null) throw new ErroApi(`"${p.nomeProjeto}" não está revisado: só projetos revisados entram no ranking.`)
    return { a, p }
  })
  const nota = itens[0].a.notaFinal!
  if (itens.some((x) => chaveNota(x.a.notaFinal!) !== chaveNota(nota))) throw new ErroApi('Os projetos não estão mais empatados. Atualize o ranking.')
  return { itens, nota: r2(nota) }
}

/** Relatório de correção já feito de um projeto, em texto: pontos de cada parte, nível e justificativa de cada critério, e o resumo. */
function relatorioDaAvaliacao(a: Avaliacao) {
  const pontos = notaPorParte(a)
  const blocos: string[] = [`Nota final: ${fmtPontos(a.desempate?.notaBase ?? a.notaFinal ?? 0)} de ${NOTA_MAXIMA}`]
  for (const parte of Object.keys(a.distribuicao ?? {}) as Parte[]) {
    const pa = a.partes[parte]
    const r = pa && db.rubricas.find((x) => x.id === pa.rubricaId)
    if (!pa || !r) continue
    const n = calcularNota(r, pa.notas)
    const linhas = [`## ${NOMES_PARTE[parte]}: ${fmtPontos(pontos[parte] ?? 0)} de ${fmtPontos(a.distribuicao?.[parte] ?? 0)} pontos (rubrica "${r.nome}": ${fmtPontos(n.total)} de ${fmtPontos(n.maximoTotal)})`]
    for (const c of [...r.criterios].sort((x, y) => x.ordem - y.ordem)) {
      const nc = pa.notas.find((x) => x.criterioId === c.id)
      let valor: string
      if (c.desempate) valor = `critério de desempate da rubrica: ${nc?.notaLivre === null || nc?.notaLivre === undefined ? 'sem nota' : `${fmtPontos(nc.notaLivre)} de ${DESEMPATE_MAXIMO}`}`
      else if (nc?.zerado) valor = 'zerado'
      else {
        const nivel = c.niveis.find((l) => l.id === nc?.nivelId)
        valor = nivel ? `nível ${nivel.nivel} (${nivel.descricao}), ${fmtPontos(nivel.pontos)} pontos` : 'sem nível'
      }
      linhas.push(`- ${c.nome}: ${valor}`)
      if (nc?.justificativa.trim()) linhas.push(`  Justificativa: ${nc.justificativa.trim().replace(/\n+/g, '\n  ')}`)
    }
    blocos.push(linhas.join('\n'))
  }
  const resumo = resumoSemDesempate(a.resumo)
  if (resumo) blocos.push(`## Resumo da avaliação\n${resumo}`)
  return blocos.join('\n\n')
}

export interface SugestaoDesempate { ordem: { avaliacaoId: string; criterio: string }[]; resumo: string; modelo: string }

/**
 * Pede ao Claude a ordem dos projetos empatados. Vão só os relatórios de correção já feitos
 * e as rubricas (texto): nenhum PDF, apresentação ou vídeo é enviado de novo.
 */
export async function sugerirDesempate(ids: string[]): Promise<SugestaoDesempate> {
  const { itens } = grupoValido(ids)
  if (!(await iaDisponivel())) throw new ErroApi('Cadastre sua chave da IA em Configurações, ou escolha usar o plano Claude (Claude Code), para desempatar com IA.')
  const rubricas = new Map<string, { titulo: string; rubrica: Rubrica }>()
  for (const { a } of itens) {
    for (const parte of Object.keys(a.distribuicao ?? {}) as Parte[]) {
      const rid = a.partes[parte]?.rubricaId
      const r = rid && db.rubricas.find((x) => x.id === rid)
      if (!r) continue
      const atual = rubricas.get(r.id)
      const titulo = `Rubrica ${DA_PARTE[parte]}`
      if (!atual) rubricas.set(r.id, { titulo, rubrica: clone(r) })
      else if (!atual.titulo.includes(titulo)) atual.titulo += ` e ${titulo.replace('Rubrica ', '')}`
    }
  }
  const chaves = itens.map((_, i) => `P${i + 1}`)
  const resposta = await ponte.iaDesempatar({
    rubricas: [...rubricas.values()], desempateMaximo: DESEMPATE_MAXIMO,
    projetos: itens.map(({ a, p }, i) => ({ id: chaves[i], nome: p.nomeProjeto, relatorio: relatorioDaAvaliacao(a) })),
  })
  const dados = resposta.dados as { ordem?: { projeto?: unknown; criterio?: unknown }[]; resumo?: unknown }
  const vistos = new Set<string>()
  const ordem: SugestaoDesempate['ordem'] = []
  for (const o of Array.isArray(dados?.ordem) ? dados.ordem : []) {
    const k = chaves.indexOf(String(o?.projeto))
    if (k < 0 || vistos.has(chaves[k])) continue
    vistos.add(chaves[k])
    // Se a IA citar os outros pelo código (P1, P2…), troca pelo nome do projeto.
    const texto = String(o?.criterio ?? '').replace(/\bP(\d{1,2})\b/g, (m, n) => itens[Number(n) - 1]?.p.nomeProjeto ?? m)
    ordem.push({ avaliacaoId: itens[k].a.id, criterio: textoLimpo(texto, 2000) })
  }
  if (!ordem.length) throw new ErroApi('A IA não devolveu uma ordem para estes projetos. Tente de novo ou ordene sem IA.')
  // Se a IA esquecer algum projeto, ele vai para o fim, sem texto, para o professor decidir.
  for (const [k, { a }] of itens.entries()) if (!vistos.has(chaves[k])) ordem.push({ avaliacaoId: a.id, criterio: '' })
  return { ordem, resumo: textoLimpo(String(dados?.resumo ?? ''), 2000), modelo: textoLimpo(resposta.modelo, 80) }
}

/**
 * Notas depois do desempate: o primeiro mantém a nota do empate e cada um dos seguintes
 * fica um passo abaixo do anterior (0,1 ponto; 0,01 se não couber antes da próxima nota do ranking),
 * sem chegar na nota de nenhum outro projeto revisado.
 */
export async function notasDoDesempate(ids: string[]) {
  const { nota } = grupoValido(ids)
  const abaixo = doRanking().filter((a) => !ids.includes(a.id) && a.notaFinal! < nota - 0.001).map((a) => a.notaFinal!)
  const folga = nota - (abaixo.length ? Math.max(...abaixo) : 0)
  const passo = [0.1, 0.01].find((p) => p * (ids.length - 1) < folga - 0.0001)
  if (passo === undefined) throw new ErroApi('Não há espaço entre esta nota e a próxima do ranking para desempatar. Ajuste a nota pela revisão.')
  return ids.map((_, i) => r2(nota - i * passo))
}

/**
 * Aplica a ordem escolhida pelo professor: muda a nota final para não haver mais empate e
 * guarda o "Critério desempate" de cada projeto, que aparece no relatório final e no CSV.
 */
export async function aplicarDesempate(ordem: { avaliacaoId: string; criterio: string }[], modelo: string | null) {
  const u = autor()
  const ids = ordem.map((o) => o.avaliacaoId)
  const { itens, nota } = grupoValido(ids)
  const textos = ordem.map((o) => textoLimpo(o.criterio, 2000))
  const semTexto = textos.findIndex((t) => !t)
  if (semTexto >= 0) throw new ErroApi(`Escreva o critério de desempate de "${itens[semTexto].p.nomeProjeto}".`)
  const novas = await notasDoDesempate(ids)
  const em = agora()
  for (const [i, { a }] of itens.entries()) {
    const notaBase = a.desempate?.notaBase ?? a.notaFinal!
    const d: Desempate = {
      notaBase, ajuste: r2(novas[i] - notaBase), notaEmpate: nota, posicao: i + 1, empatados: itens.length,
      criterio: textos[i], modelo: modelo ? textoLimpo(modelo, 80) : null, por: u, em,
    }
    a.desempate = d
    a.resumo = textoLimpo(resumoComDesempate(a.resumo, d), 10000)
    a.notaFinal = novas[i]
    a.atualizadoEm = em
    db.historico.push({
      id: novoId('h'), avaliacaoId: a.id, usuarioId: u, acao: 'desempate', modelo: d.modelo, nota: novas[i],
      observacao: textoDoDesempate(d), em,
    })
  }
  await persistir()
  return novas
}
