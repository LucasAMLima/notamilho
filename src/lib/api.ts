/**
 * Camada de dados do app.
 *
 * Hoje usa um banco em memória com dados de exemplo (salvo no localStorage
 * para a demonstração sobreviver a recarregamentos). Para ligar ao backend
 * real, reimplemente cada função mantendo as mesmas assinaturas:
 *   - tabelas: profiles, user_roles, projetos, avaliacoes, notas_criterio,
 *     rubricas, criterios, criterio_niveis, criterio_nivel_itens, historico_revisoes
 *   - storage: bucket de arquivos .sb3
 *   - funções de servidor: avaliar com IA, importar rubrica com IA,
 *     analisar .sb3, importar CSV, criar usuário, resetar senha
 * Nenhuma chamada aponta para o backend do site original.
 */
import { gerarSeed } from '@/content/seed'
import { calcularNota } from './nota'
import { analisarSb3 } from './sb3'
import type {
  Avaliacao, NotaCriterio, Pagina, Perfil, Projeto, RegistroHistorico, Rubrica,
  StatusAvaliacao, StatusProjeto, Subcategoria, Usuario,
} from './types'

const CHAVE = 'notamilho:db:v2'
const CHAVE_SESSAO = 'notamilho:sessao'
type DB = ReturnType<typeof gerarSeed> & { senhas: Record<string, string> }

function carregar(): DB {
  try {
    const bruto = localStorage.getItem(CHAVE)
    if (bruto) return JSON.parse(bruto)
  } catch { /* segue com seed */ }
  const seed = gerarSeed()
  const senhas = Object.fromEntries(seed.usuarios.map((u) => [u.id, u.trocarSenha ? 'temporaria1' : 'agrinho123']))
  return { ...seed, senhas }
}
let db: DB = carregar()
const persistir = () => {
  try { localStorage.setItem(CHAVE, JSON.stringify(db)) } catch { /* cota cheia: ignora na demo */ }
}
export function restaurarDadosDeExemplo() {
  try { localStorage.removeItem(CHAVE) } catch { /* sem storage */ }
  db = carregar()
}

const espera = (ms = 120 + Math.random() * 250) => new Promise((r) => setTimeout(r, ms))
const agora = () => new Date().toISOString()
const novoId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const clone = <T,>(x: T): T => structuredClone(x)
export class ErroApi extends Error {}

/* ---------------- Sessão ---------------- */

const ls = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return memoria.get(k) ?? null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { memoria.set(k, v) } },
  del: (k: string) => { try { localStorage.removeItem(k) } catch { memoria.delete(k) } },
}
const memoria = new Map<string, string>()

export function usuarioDaSessao(): Usuario | null {
  const id = ls.get(CHAVE_SESSAO)
  const u = id ? db.usuarios.find((x) => x.id === id) : null
  return u ? clone(u) : null
}
function exigirUsuario(...perfis: Perfil[]): Usuario {
  const u = usuarioDaSessao()
  if (!u) throw new ErroApi('Sua sessão expirou. Entre de novo.')
  if (perfis.length && !perfis.includes(u.perfil)) throw new ErroApi('Seu perfil não permite esta ação.')
  return u
}

export async function entrar(email: string, senha: string) {
  await espera(400)
  const u = db.usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
  if (!u || db.senhas[u.id] !== senha) throw new ErroApi('E-mail ou senha incorretos.')
  ls.set(CHAVE_SESSAO, u.id)
  return clone(u)
}
export async function sair() {
  await espera(100)
  ls.del(CHAVE_SESSAO)
}
export async function trocarSenha(nova: string) {
  const u = exigirUsuario()
  await espera()
  if (nova.length < 6) throw new ErroApi('A senha precisa ter pelo menos 6 caracteres.')
  db.senhas[u.id] = nova
  db.usuarios.find((x) => x.id === u.id)!.trocarSenha = false
  persistir()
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
const nomeUsuario = (id: string | null) => (id ? db.usuarios.find((u) => u.id === id)?.nome ?? '—' : '—')

/* ---------------- Dashboard ---------------- */

export async function contadores() {
  exigirUsuario()
  await espera()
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
  exigirUsuario()
  await espera()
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
  exigirUsuario()
  await espera()
  const p = db.projetos.find((x) => x.id === id)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const avaliacoes = db.avaliacoes
    .filter((a) => a.projetoId === id)
    .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
    .map((a) => ({ ...clone(a), avaliador: nomeUsuario(a.revisadoPor ?? a.criadoPor) }))
  return { projeto: linhaProjeto(p), avaliacoes }
}

export type ProjetoEntrada = Pick<Projeto, 'nomeProjeto' | 'nomeEstudante' | 'nre' | 'tipo' | 'linkProjeto' | 'anoEscolar' | 'subcategoria' | 'status' | 'rubricaId'>

const arquivosSb3 = new Map<string, File>()

/** Projetos podem repetir o nome (mesmo tema), mas não para o mesmo estudante. */
function duplicado(nomeProjeto: string, nomeEstudante: string, excetoId?: string) {
  return db.projetos.some((p) => p.id !== excetoId && normal(p.nomeProjeto.trim()) === normal(nomeProjeto.trim()) && normal(p.nomeEstudante.trim()) === normal(nomeEstudante.trim()))
}

export async function salvarProjeto(entrada: ProjetoEntrada, arquivo: File | null, id?: string, onProgresso?: (pct: number) => void) {
  const u = exigirUsuario('admin', 'avaliador')
  if (duplicado(entrada.nomeProjeto, entrada.nomeEstudante, id)) throw new ErroApi(`Já existe o projeto "${entrada.nomeProjeto}" de ${entrada.nomeEstudante}. Projetos com o mesmo nome precisam ser de estudantes diferentes.`)
  if (arquivo) {
    if (!arquivo.name.toLowerCase().endsWith('.sb3')) throw new ErroApi('Envie um arquivo .sb3.')
    if (arquivo.size > 100 * 1024 * 1024) throw new ErroApi('O arquivo passa de 100 MB.')
    // TODO(backend): enviar ao storage. Aqui só simulamos o progresso.
    for (let pct = 10; pct <= 100; pct += 30) { onProgresso?.(pct); await espera(120) }
  } else await espera()
  const evid = arquivo ? await analisarSb3(arquivo) : null
  if (id) {
    const p = db.projetos.find((x) => x.id === id)
    if (!p) throw new ErroApi('Projeto não encontrado.')
    Object.assign(p, entrada)
    const av = db.avaliacoes.find((a) => a.projetoId === p.id)
    if (av) av.status = p.status
    if (arquivo) { p.sb3Nome = arquivo.name; p.sb3Evidencias = evid; p.sb3AnalisadoEm = agora(); arquivosSb3.set(p.id, arquivo) }
    persistir()
    return clone(p)
  }
  if (entrada.tipo === 'scratch' && !arquivo) throw new ErroApi('Envie o arquivo .sb3 do projeto.')
  const p: Projeto = {
    ...entrada,
    id: novoId('p'),
    sb3Nome: arquivo?.name ?? '',
    sb3Evidencias: evid,
    sb3AnalisadoEm: evid ? agora() : null,
    criadoPor: u.id,
    criadoEm: agora(),
  }
  if (arquivo) arquivosSb3.set(p.id, arquivo)
  db.projetos.unshift(p)
  persistir()
  return clone(p)
}

export async function reanalisarSb3(id: string) {
  exigirUsuario('admin', 'avaliador')
  const p = db.projetos.find((x) => x.id === id)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const arquivo = arquivosSb3.get(id)
  await espera(700)
  // TODO(backend): baixar o .sb3 do storage e analisar de novo no servidor.
  if (arquivo) p.sb3Evidencias = await analisarSb3(arquivo)
  p.sb3AnalisadoEm = agora()
  persistir()
}

export async function excluirProjeto(id: string) {
  exigirUsuario('admin', 'avaliador')
  await espera()
  const avs = db.avaliacoes.filter((a) => a.projetoId === id).map((a) => a.id)
  db.projetos = db.projetos.filter((p) => p.id !== id)
  db.avaliacoes = db.avaliacoes.filter((a) => a.projetoId !== id)
  db.historico = db.historico.filter((h) => !avs.includes(h.avaliacaoId))
  persistir()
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
    else if (!/^https:\/\/github\.com\/[^/]+\/[^/]+/.test(linha.linkProjeto)) linha.erro = 'Link do GitHub inválido'
    return linha
  })
}
export async function importarCsvProjetos(linhas: LinhaCsv[]) {
  const u = exigirUsuario('admin', 'avaliador')
  await espera(600)
  // TODO(backend): função de servidor de importação.
  const validas = linhas.filter((l) => !l.erro)
  for (const l of validas) {
    db.projetos.unshift({
      id: novoId('p'), nomeProjeto: l.nomeProjeto, nomeEstudante: l.nomeEstudante, nre: l.nre, tipo: 'github',
      linkProjeto: l.linkProjeto, sb3Nome: '', sb3Evidencias: null, sb3AnalisadoEm: null, anoEscolar: null,
      subcategoria: 'frontend', status: 'pendente', rubricaId: 'rub-front', criadoPor: u.id, criadoEm: agora(),
    })
  }
  persistir()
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
  exigirUsuario()
  await espera()
  return paginar(filtrarAvaliacoes(f), f.pagina)
}

/** CSV no formato da planilha oficial: critérios com nível de 0 a 3 e nota final. */
export async function exportarCsv(f: FiltroAvaliacoes) {
  exigirUsuario()
  await espera()
  const xs = filtrarAvaliacoes(f)
  const rubs = db.rubricas.filter((r) => xs.some((a) => a.rubricaId === r.id))
  const crits = rubs.flatMap((r) => r.criterios)
  const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const cab = ['Projeto', 'Estudante', 'NRE', 'Subcategoria', 'Rubrica', ...crits.map((c) => c.nome), 'Nota final', 'Status']
  const linhas = xs.map((a) => {
    const p = db.projetos.find((x) => x.id === a.projetoId)
    return [
      a.projetoNome, a.estudante, p?.nre ?? '', a.subcategoria, a.rubricaNome,
      ...crits.map((c) => {
        const n = a.notas.find((x) => x.criterioId === c.id)
        if (!n) return ''
        if (c.desempate) return n.notaLivre ?? ''
        if (n.zerado) return 0
        return c.niveis.find((l) => l.id === n.nivelId)?.nivel ?? ''
      }),
      a.notaFinal ?? '', a.status,
    ].map(esc).join(';')
  })
  return '﻿' + [cab.map(esc).join(';'), ...linhas].join('\n')
}

export async function obterAvaliacao(id: string) {
  exigirUsuario()
  await espera()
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
  const u = exigirUsuario('admin', 'avaliador')
  await espera()
  const p = db.projetos.find((x) => x.id === projetoId)
  if (!p) throw new ErroApi('Projeto não encontrado.')
  const existente = db.avaliacoes.find((a) => a.projetoId === projetoId)
  if (existente) throw new ErroApi('Este projeto já tem avaliação. Cada projeto tem uma só.')
  const r = db.rubricas.find((x) => x.id === p.rubricaId)
  if (!r) throw new ErroApi('O projeto não tem rubrica definida.')
  const a: Avaliacao = {
    id: novoId('a'), projetoId, rubricaId: r.id, status: 'em_avaliacao', notaFinal: null, resumo: '',
    revisadoHumanamente: false, notas: notasVazias(r), criadoPor: u.id, revisadoPor: null, criadoEm: agora(), atualizadoEm: agora(),
  }
  db.avaliacoes.push(a)
  p.status = 'em_avaliacao'
  db.historico.push({ id: novoId('h'), avaliacaoId: a.id, usuarioId: u.id, acao: 'criada', modelo: null, nota: null, observacao: '', em: agora() })
  persistir()
  return a.id
}

export type Situacao = 'aguardando_revisao' | 'revisado' | 'rejeitado'
export interface RevisaoEntrada {
  notas: NotaCriterio[]
  resumo: string
  situacao: Situacao
  observacao: string
}
export async function salvarRevisao(id: string, e: RevisaoEntrada) {
  const u = exigirUsuario('admin', 'avaliador')
  await espera(350)
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const r = db.rubricas.find((x) => x.id === a.rubricaId)!
  const nota = calcularNota(r, e.notas)
  const humano = e.situacao !== 'aguardando_revisao'
  Object.assign(a, {
    notas: clone(e.notas), resumo: e.resumo, status: e.situacao, revisadoHumanamente: humano,
    notaFinal: nota.total, revisadoPor: humano ? u.id : a.revisadoPor, atualizadoEm: agora(),
  })
  const p = db.projetos.find((x) => x.id === a.projetoId)
  if (p) p.status = e.situacao
  db.historico.push({ id: novoId('h'), avaliacaoId: id, usuarioId: u.id, acao: 'revisao_manual', modelo: null, nota: nota.total, observacao: e.observacao, em: agora() })
  persistir()
  return nota
}

/**
 * Stub da correção por IA. O original chama uma função de servidor com o modelo
 * openai/gpt-5-mini. TODO(backend): trocar por essa chamada.
 * Aqui escolhemos níveis a partir das evidências do .sb3 para a demo ficar crível.
 */
export async function avaliarComIA(id: string): Promise<{ notas: NotaCriterio[]; resumo: string }> {
  const u = exigirUsuario('admin', 'avaliador')
  await espera(1600)
  const a = db.avaliacoes.find((x) => x.id === id)
  if (!a) throw new ErroApi('Avaliação não encontrada.')
  const r = db.rubricas.find((x) => x.id === a.rubricaId)!
  const p = db.projetos.find((x) => x.id === a.projetoId)!
  const forca = p.sb3Evidencias ? Math.min(3, 1 + Math.floor(p.sb3Evidencias.totais.blocos / 120)) : 2
  const notas = r.criterios.map((c, i): NotaCriterio => {
    if (c.desempate) return { criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: 5 + forca, justificativa: 'Sugestão da IA com base no conjunto do projeto.' }
    const nivel = c.niveis[Math.max(1, Math.min(3, forca - (i % 2)))]
    return {
      criterioId: c.id, nivelId: nivel.id, itensMarcados: nivel.itens.map((x) => x.id), zerado: false, notaLivre: null,
      justificativa: `Atende ao nível ${nivel.descricao.toLowerCase()}: ${nivel.itens.map((x) => x.texto.toLowerCase()).join(', ') || 'critério básico'}.`,
    }
  })
  const total = calcularNota(r, notas).total
  db.historico.push({ id: novoId('h'), avaliacaoId: id, usuarioId: u.id, acao: 'ia', modelo: 'stub-local (demo)', nota: total, observacao: 'Sugestão automática por critério.', em: agora() })
  persistir()
  return { notas, resumo: 'Projeto alinhado ao tema, com boa interação. Sugestão gerada automaticamente: confira cada critério.' }
}

export async function historicoDaAvaliacao(id: string) {
  exigirUsuario()
  await espera()
  return db.historico
    .filter((h) => h.avaliacaoId === id)
    .sort((a, b) => b.em.localeCompare(a.em))
    .map((h): RegistroHistorico & { usuario: string } => ({ ...clone(h), usuario: nomeUsuario(h.usuarioId) }))
}

/** Próxima avaliação a corrigir (N2): em avaliação primeiro, depois aguardando revisão. */
export async function proximaPendente(excetoId: string) {
  await espera(60)
  const ordem: StatusProjeto[] = ['em_avaliacao', 'aguardando_revisao']
  for (const s of ordem) {
    const a = db.avaliacoes.filter((x) => x.id !== excetoId && x.status === s).sort((x, y) => x.criadoEm.localeCompare(y.criadoEm))[0]
    if (a) return a.id
  }
  return null
}

/* ---------------- Rubricas ---------------- */

export async function listarRubricas() {
  exigirUsuario()
  await espera()
  return db.rubricas.map((r) => ({
    ...clone(r),
    totalCriterios: r.criterios.length,
    emUso: db.projetos.filter((p) => p.rubricaId === r.id).length,
  }))
}
export async function obterRubrica(id: string) {
  exigirUsuario()
  await espera()
  const r = db.rubricas.find((x) => x.id === id)
  if (!r) throw new ErroApi('Rubrica não encontrada.')
  return clone(r)
}
export async function salvarRubrica(r: Rubrica) {
  exigirUsuario('admin')
  await espera(300)
  const i = db.rubricas.findIndex((x) => x.id === r.id)
  if (i >= 0) db.rubricas[i] = clone(r)
  else db.rubricas.push(clone(r))
  persistir()
  return clone(r)
}
export async function excluirRubrica(id: string) {
  exigirUsuario('admin')
  await espera()
  if (db.projetos.some((p) => p.rubricaId === id)) throw new ErroApi('Há projetos usando esta rubrica. Troque a rubrica deles antes de excluir.')
  db.rubricas = db.rubricas.filter((r) => r.id !== id)
  persistir()
}
export function rubricaVazia(nome = 'Nova rubrica'): Rubrica {
  return { id: novoId('rub'), nome, descricao: '', versao: '1.0', ativa: false, criterios: [] }
}

/**
 * Stub da importação de rubrica com IA (arquivo ≤ 2 MB ou texto colado).
 * TODO(backend): função de servidor que extrai critérios, níveis e itens.
 * A demo transforma cada linha que começa com "-" ou número em um critério.
 */
export async function importarRubricaComIA(entrada: { texto?: string; arquivo?: File }): Promise<Rubrica> {
  exigirUsuario('admin')
  if (entrada.arquivo && entrada.arquivo.size > 2 * 1024 * 1024) throw new ErroApi('O arquivo passa de 2 MB.')
  const texto = entrada.texto ?? (entrada.arquivo ? await entrada.arquivo.text() : '')
  await espera(1500)
  const linhas = texto.split('\n').map((l) => l.trim()).filter((l) => /^(-|\*|\d+[.)])\s*/.test(l)).slice(0, 12)
  if (!linhas.length) throw new ErroApi('Não encontrei critérios no texto. Use uma linha por critério, começando com "-" ou número.')
  const r = rubricaVazia(texto.split('\n').find((l) => l.trim())?.trim().slice(0, 80) || 'Rubrica importada')
  r.criterios = linhas.map((l, i) => {
    const id = novoId('c')
    return {
      id, nome: l.replace(/^(-|\*|\d+[.)])\s*/, '').slice(0, 120), foco: '', peso: 1, ordem: i + 1, desempate: false,
      permiteZerar: false, condicaoZerar: '',
      niveis: [5, 15, 20, 25].map((pontos, k) => ({ id: `${id}-n${k}`, nivel: k, pontos, descricao: ['Inicial', 'Básico', 'Bom', 'Pleno'][k], regra: '', itens: [] })),
    }
  })
  return r
}

/* ---------------- Usuários ---------------- */

export async function listarUsuarios() {
  exigirUsuario('admin')
  await espera()
  return clone(db.usuarios)
}
export async function criarUsuario(e: { nome: string; email: string; senha: string; perfil: Perfil }) {
  exigirUsuario('admin')
  await espera(400)
  if (e.senha.length < 6) throw new ErroApi('A senha temporária precisa ter pelo menos 6 caracteres.')
  if (db.usuarios.some((u) => u.email.toLowerCase() === e.email.toLowerCase())) throw new ErroApi('Já existe um usuário com este e-mail.')
  const u: Usuario = { id: novoId('u'), nome: e.nome, email: e.email, perfil: e.perfil, trocarSenha: true, criadoEm: agora() }
  db.usuarios.push(u)
  db.senhas[u.id] = e.senha
  persistir()
  return clone(u)
}
export async function alterarPerfil(id: string, perfil: Perfil) {
  const eu = exigirUsuario('admin')
  await espera()
  if (id === eu.id && perfil !== 'admin') throw new ErroApi('Você não pode tirar seu próprio acesso de administrador.')
  db.usuarios.find((u) => u.id === id)!.perfil = perfil
  persistir()
}
export async function resetarSenha(id: string, senha: string) {
  exigirUsuario('admin')
  await espera()
  if (senha.length < 6) throw new ErroApi('A senha temporária precisa ter pelo menos 6 caracteres.')
  db.senhas[id] = senha
  db.usuarios.find((u) => u.id === id)!.trocarSenha = true
  persistir()
}
