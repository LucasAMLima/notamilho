import type { Avaliacao, NotaCriterio, Projeto, RegistroHistorico, Rubrica, Sb3Evidencias, Usuario } from '@/lib/types'
import { subcategoriaPorAno } from '@/lib/rotulos'
import { rubricaFrontend, rubricaScratch } from './rubricas'

/** Dados de exemplo gerados de forma determinística. Todos os nomes são fictícios. */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}
const r = rng(2026)
const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))

const NOMES = ['Ana', 'Bruno', 'Camila', 'Davi', 'Eduarda', 'Felipe', 'Giovana', 'Heitor', 'Isabela', 'João', 'Larissa', 'Miguel', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Tiago', 'Valentina', 'Yuri', 'Lívia', 'Gustavo', 'Helena', 'Enzo', 'Beatriz', 'Arthur', 'Lorena', 'Samuel']
const SOBRENOMES = ['Andrade', 'Barbosa', 'Carvalho', 'Duarte', 'Esteves', 'Ferraz', 'Gomes', 'Kowalski', 'Lima', 'Machado', 'Nogueira', 'Oliveira', 'Pereira', 'Ribeiro', 'Schmidt', 'Tavares', 'Vieira', 'Zanella']
const TEMAS = ['Horta que conversa', 'Caminho da água', 'Abelhas em perigo', 'Do campo à mesa', 'Solo vivo', 'Guardiões da nascente', 'Feira da escola', 'Chuva certa', 'Rota do lixo', 'Sementes do futuro', 'Quiz da agricultura', 'Trator do bem', 'Fazenda solar', 'Compostagem em casa', 'Mata ciliar', 'Pomar digital', 'Clima no campo', 'Alimento sem desperdício', 'Cooperativa mirim', 'Leite da roça']
const NRES = ['Curitiba', 'Londrina', 'Maringá', 'Cascavel', 'Ponta Grossa', 'Guarapuava', 'Toledo', 'Pato Branco', 'Umuarama', 'Campo Mourão']
const SPRITES = ['Gato', 'Abelha', 'Agricultor', 'Trator', 'Nuvem', 'Sol', 'Semente', 'Botão Iniciar', 'Placar', 'Cenário', 'Narradora', 'Vaca']
const EVENTOS = ['quando a bandeira for clicada', 'quando a tecla espaço for pressionada', 'quando este ator for clicado', 'quando eu receber mensagem', 'quando o cenário mudar']

const iso = (diasAtras: number) => new Date(Date.UTC(2026, 10, 28) - diasAtras * 86400000 - int(0, 80000) * 1000).toISOString()

export const usuariosSeed: Usuario[] = [
  { id: 'u1', nome: 'Coordenação Agrinho', email: 'coordenacao@exemplo.org', perfil: 'admin', trocarSenha: false, criadoEm: iso(120) },
  { id: 'u2', nome: 'Marta Kowalski', email: 'marta@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(110) },
  { id: 'u3', nome: 'Rui Esteves', email: 'rui@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(108) },
  { id: 'u4', nome: 'Patrícia Lima', email: 'patricia@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(100) },
  { id: 'u5', nome: 'Jorge Tavares', email: 'jorge@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(98) },
  { id: 'u6', nome: 'Cláudia Ferraz', email: 'claudia@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(95) },
  { id: 'u7', nome: 'Sérgio Nogueira', email: 'sergio@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(90) },
  { id: 'u8', nome: 'Aline Machado', email: 'aline@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(88) },
  { id: 'u9', nome: 'Diego Schmidt', email: 'diego@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(80) },
  { id: 'u10', nome: 'Fernanda Zanella', email: 'fernanda@exemplo.org', perfil: 'visualizador', trocarSenha: false, criadoEm: iso(70) },
  { id: 'u11', nome: 'Henrique Vieira', email: 'henrique@exemplo.org', perfil: 'visualizador', trocarSenha: false, criadoEm: iso(60) },
  { id: 'u12', nome: 'Juliana Andrade', email: 'juliana@exemplo.org', perfil: 'avaliador', trocarSenha: false, criadoEm: iso(45) },
  { id: 'u13', nome: 'Leandro Barbosa', email: 'leandro@exemplo.org', perfil: 'visualizador', trocarSenha: false, criadoEm: iso(30) },
  { id: 'u14', nome: 'Nova Avaliadora', email: 'nova@exemplo.org', perfil: 'avaliador', trocarSenha: true, criadoEm: iso(2) },
]
const avaliadores = usuariosSeed.filter((u) => u.perfil !== 'visualizador')

function evidencias(): Sb3Evidencias {
  const n = int(2, 7)
  const sprites = Array.from({ length: n }, (_, i) => {
    const scripts = int(1, 12)
    return {
      nome: i === 0 ? 'Cenário' : SPRITES[(i * 3 + int(0, 11)) % SPRITES.length] + (i > 6 ? ` ${i}` : ''),
      scripts,
      blocos: scripts * int(3, 11),
      fantasias: int(1, 6),
      sons: int(0, 3),
      eventos: Array.from(new Set([pick(EVENTOS), pick(EVENTOS)])),
      simulacao: ['Ao iniciar, vai para a posição inicial e mostra uma fala', 'Repete: muda de fantasia e anda 10 passos', 'Se tocar em outro ator, soma 1 ponto'].slice(0, int(1, 3)),
    }
  })
  const sum = (k: 'scripts' | 'blocos' | 'fantasias' | 'sons') => sprites.reduce((a, s) => a + s[k], 0)
  return {
    sprites,
    totais: { sprites: n, scripts: sum('scripts'), blocos: sum('blocos'), variaveis: int(0, 6), listas: int(0, 2), fantasias: sum('fantasias'), sons: sum('sons'), blocosProprios: int(0, 3) },
    eventos: Array.from(new Set(sprites.flatMap((s) => s.eventos))),
  }
}

function notasAleatorias(rub: Rubrica, completas: boolean): NotaCriterio[] {
  return rub.criterios.map((c) => {
    if (c.desempate) return { criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: completas ? int(4, 10) : null, justificativa: '' }
    const nivel = c.niveis[int(1, 3)]
    return {
      criterioId: c.id,
      nivelId: completas ? nivel.id : null,
      itensMarcados: completas ? nivel.itens.filter(() => r() > 0.25).map((i) => i.id) : [],
      zerado: false,
      notaLivre: null,
      justificativa: completas ? `Nível ${nivel.descricao.toLowerCase()}: ${nivel.itens[0]?.texto.toLowerCase() ?? 'atende ao básico'}.` : '',
    }
  })
}

export function gerarSeed() {
  const rubricas: Rubrica[] = [structuredClone(rubricaScratch), structuredClone(rubricaFrontend)]
  const projetos: Projeto[] = []
  const avaliacoes: Avaliacao[] = []
  const historico: RegistroHistorico[] = []

  for (let i = 0; i < 157; i++) {
    const scratch = i < 105
    const ano = scratch ? int(6, 9) : null
    const nome = `${pick(NOMES)} ${pick(SOBRENOMES)}`
    const dias = int(3, 60)
    const status = i % 11 === 3 ? 'pendente' : i % 14 === 5 ? 'aguardando_revisao' : 'revisado'
    const p: Projeto = {
      id: `p${String(i + 1).padStart(3, '0')}`,
      nomeProjeto: `${pick(TEMAS)}${r() > 0.7 ? ' ' + int(2, 3) : ''}`,
      nomeEstudante: nome + (projetos.some((x) => x.nomeEstudante === nome) ? ` ${SOBRENOMES[i % SOBRENOMES.length]}` : ''),
      nre: r() > 0.15 ? pick(NRES) : '',
      tipo: scratch ? 'scratch' : 'github',
      linkProjeto: scratch ? '' : `https://github.com/${nome.split(' ')[0].toLowerCase()}-${int(10, 99)}/agrinho-2026`,
      sb3Nome: scratch ? `${nome.split(' ')[0].toLowerCase()}-agrinho.sb3` : '',
      sb3Evidencias: scratch ? evidencias() : null,
      sb3AnalisadoEm: scratch ? iso(dias - 1) : null,
      anoEscolar: ano,
      subcategoria: scratch ? subcategoriaPorAno(ano)! : 'frontend',
      status,
      rubricaId: scratch ? 'rub-scratch' : 'rub-front',
      criadoPor: pick(avaliadores).id,
      criadoEm: iso(dias),
    }
    projetos.push(p)
    if (status === 'pendente') continue

    const rub = rubricas.find((x) => x.id === p.rubricaId)!
    const avaliador = pick(avaliadores).id
    const notas = notasAleatorias(rub, true)
    const pontos = rub.criterios.reduce((a, c) => {
      const n = notas.find((x) => x.criterioId === c.id)!
      return a + (c.desempate ? n.notaLivre ?? 0 : c.niveis.find((l) => l.id === n.nivelId)?.pontos ?? 0)
    }, 0)
    const revisada = status === 'revisado'
    const a: Avaliacao = {
      id: `a${String(avaliacoes.length + 1).padStart(3, '0')}`,
      projetoId: p.id,
      rubricaId: rub.id,
      status,
      notaFinal: pontos,
      resumo: 'Projeto coerente com o tema. Pontos fortes na interação; pode melhorar a organização das instruções.',
      revisadoHumanamente: revisada,
      notas,
      criadoPor: avaliador,
      revisadoPor: revisada ? avaliador : null,
      criadoEm: iso(dias - 1),
      atualizadoEm: iso(dias - 2),
    }
    avaliacoes.push(a)
    historico.push({ id: `h${historico.length + 1}`, avaliacaoId: a.id, usuarioId: avaliador, acao: 'ia', modelo: 'openai/gpt-5-mini', nota: pontos, observacao: 'Avaliação automática por critério.', em: a.criadoEm })
    if (revisada) historico.push({ id: `h${historico.length + 1}`, avaliacaoId: a.id, usuarioId: avaliador, acao: 'revisao_manual', modelo: null, nota: pontos, observacao: 'Conferido critério a critério.', em: a.atualizadoEm })

  }
  // Alguns projetos com avaliação pendente (para a fila de trabalho)
  for (const p of projetos.filter((x) => x.status === 'pendente').slice(0, 6)) {
    const rub = rubricas.find((x) => x.id === p.rubricaId)!
    p.status = 'em_avaliacao'
    const id = `a${String(avaliacoes.length + 1).padStart(3, '0')}`
    avaliacoes.push({ id, projetoId: p.id, rubricaId: rub.id, status: 'em_avaliacao', notaFinal: null, resumo: '', revisadoHumanamente: false, notas: notasAleatorias(rub, false), criadoPor: 'u2', revisadoPor: null, criadoEm: iso(1), atualizadoEm: iso(1) })
    historico.push({ id: `h${historico.length + 1}`, avaliacaoId: id, usuarioId: 'u2', acao: 'criada', modelo: null, nota: null, observacao: '', em: iso(1) })
  }
  return { usuarios: structuredClone(usuariosSeed), rubricas, projetos, avaliacoes, historico }
}
