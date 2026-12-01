import { maximosIguais, niveisPadrao } from '@/lib/nota'
import type { Criterio, Rubrica } from '@/lib/types'

/**
 * Rubricas de exemplo. Os textos foram escritos para a demonstração;
 * troque pelos textos oficiais (importação com IA ou editor).
 */
type CritDef = [nome: string, foco: string, itens: string[][], zerar?: string]

const NIVEIS = [
  { descricao: 'Inicial', regra: 'Não atende os itens do nível Básico' },
  { descricao: 'Básico', regra: 'Atende no mínimo 1 dos itens' },
  { descricao: 'Bom', regra: 'Atende no mínimo 2 dos itens' },
  { descricao: 'Pleno', regra: 'Atende todos os itens, incluindo os obrigatórios' },
]

/**
 * Nota máxima de 100: o desempate vale até 10 e os outros 90 pontos são
 * divididos igualmente entre os critérios (ver maximosIguais em lib/nota.ts).
 */
function montar(prefixo: string, defs: CritDef[], desempate: [string, string]): Criterio[] {
  const maximos = maximosIguais(defs.length)
  const lista: Criterio[] = defs.map(([nome, foco, itens, zerar], i) => ({
    id: `${prefixo}-c${i + 1}`,
    nome,
    foco,
    peso: 1,
    ordem: i + 1,
    desempate: false,
    permiteZerar: Boolean(zerar),
    condicaoZerar: zerar ?? '',
    niveis: NIVEIS.map((n, k) => ({
      id: `${prefixo}-c${i + 1}-n${k}`,
      nivel: k,
      pontos: niveisPadrao(maximos[i])[k],
      descricao: n.descricao,
      regra: n.regra,
      itens: (itens[k] ?? []).map((t, j) => ({
        id: `${prefixo}-c${i + 1}-n${k}-i${j}`,
        texto: t,
        obrigatorio: k === 3 && j === 0,
      })),
    })),
  }))
  lista.push({
    id: `${prefixo}-d`,
    nome: desempate[0],
    foco: desempate[1],
    peso: 0,
    ordem: defs.length + 1,
    desempate: true,
    permiteZerar: false,
    condicaoZerar: '',
    niveis: [],
  })
  return lista
}

export const rubricaScratch: Rubrica = {
  id: 'rub-scratch',
  nome: 'Programação em Scratch',
  descricao: 'Para projetos Scratch dos anos finais do ensino fundamental (Subcategorias 1 e 2).',
  versao: '2026.2',
  ativa: true,
  criterios: montar(
    'scr',
    [
      ['Objetivo do projeto', 'O projeto trata do tema do concurso e deixa claro o que pretende mostrar.', [[], ['Tema identificável'], ['Tema identificável', 'Mensagem clara para o público'], ['Tag agrinho no projeto', 'Mensagem clara', 'Proposta de ação']], 'O projeto não tem a tag agrinho'],
      ['Criatividade e originalidade', 'Ideias próprias, sem cópia de projetos prontos.', [[], ['Personagens ou cenários próprios'], ['Personagens próprios', 'Interação original'], ['Personagens próprios', 'Interação original', 'Narrativa com começo, meio e fim']], 'Projeto copiado de outro autor'],
      ['Lógica de programação', 'Uso de estruturas de controle, variáveis e eventos.', [[], ['Usa repetição ou condição'], ['Repetição e condição', 'Usa variáveis'], ['Repetição e condição', 'Variáveis ou listas', 'Blocos próprios']]],
      ['Interatividade', 'O usuário participa do projeto, não só assiste.', [[], ['Responde a clique ou tecla'], ['Responde a clique ou tecla', 'Há escolhas que mudam o resultado'], ['Responde a entradas', 'Escolhas mudam o resultado', 'Há retorno ao usuário (pontos, mensagens)']]],
      ['Narrativa e apresentação', 'Organização visual, sons e clareza das instruções.', [[], ['Tem instruções'], ['Tem instruções', 'Sons ou trilha coerentes'], ['Instruções claras', 'Sons coerentes', 'Transições entre cenas']]],
      ['Organização do código', 'Scripts legíveis, sem blocos soltos ou duplicados.', [[], ['Poucos blocos soltos'], ['Sem blocos soltos', 'Scripts por função'], ['Sem blocos soltos', 'Scripts por função', 'Nomes de variáveis claros']]],
    ],
    ['Desempate: impacto da proposta', 'Nota livre de 0 a 10, usada só para desempate.'],
  ),
}

export const rubricaFrontend: Rubrica = {
  id: 'rub-front',
  nome: 'Desenvolvimento Front-end',
  descricao: 'Para sites publicados no GitHub (HTML, CSS e JavaScript).',
  versao: '2026.1',
  ativa: true,
  criterios: montar(
    'fe',
    [
      ['Tema e conteúdo', 'O site trata do tema do concurso com conteúdo próprio.', [[], ['Tema identificável'], ['Tema identificável', 'Textos próprios'], ['Tag agrinho no repositório', 'Textos próprios', 'Fontes citadas']], 'O repositório não tem a tag agrinho'],
      ['Layout e responsividade', 'Funciona bem no celular e no computador.', [[], ['Layout organizado'], ['Layout organizado', 'Adapta ao celular'], ['Adapta ao celular', 'Hierarquia visual clara', 'Sem rolagem lateral']]],
      ['Acessibilidade', 'Contraste, textos alternativos e navegação por teclado.', [[], ['Imagens com alt'], ['Imagens com alt', 'Contraste adequado'], ['Imagens com alt', 'Contraste adequado', 'Navegável por teclado']]],
      ['Código', 'HTML semântico, CSS organizado e JavaScript funcional.', [[], ['HTML válido'], ['HTML semântico', 'CSS em arquivo próprio'], ['HTML semântico', 'CSS organizado', 'JavaScript com interação']]],
    ],
    ['Desempate: publicação e documentação', 'Nota livre de 0 a 10 (README, site publicado).'],
  ),
}
