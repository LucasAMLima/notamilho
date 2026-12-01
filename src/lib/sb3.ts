import { unzip } from 'fflate'
import type { Sb3Evidencias, Sb3Sprite } from './types'

/**
 * Análise estática de um arquivo Scratch 3 (.sb3): lê o project.json do zip
 * e conta sprites, scripts, blocos, variáveis, listas, fantasias, sons,
 * blocos próprios e eventos. Não executa o projeto.
 * O original fazia isso no servidor; aqui roda no navegador e pode ser
 * movido para o servidor sem mudar a interface.
 */
const EVENTOS: Record<string, string> = {
  event_whenflagclicked: 'quando a bandeira for clicada',
  event_whenkeypressed: 'quando uma tecla for pressionada',
  event_whenthisspriteclicked: 'quando este ator for clicado',
  event_whenstageclicked: 'quando o palco for clicado',
  event_whenbroadcastreceived: 'quando eu receber mensagem',
  event_whenbackdropswitchesto: 'quando o cenário mudar',
  event_whengreaterthan: 'quando volume/cronômetro passar de',
  control_start_as_clone: 'quando eu começar como clone',
}
const ACOES: Record<string, string> = {
  motion_movesteps: 'anda', motion_gotoxy: 'vai para uma posição', motion_glidesecstoxy: 'desliza',
  looks_sayforsecs: 'fala', looks_say: 'fala', looks_thinkforsecs: 'pensa', looks_switchcostumeto: 'troca de fantasia',
  looks_nextcostume: 'muda de fantasia', looks_hide: 'se esconde', looks_show: 'aparece', sound_playuntildone: 'toca som',
  sound_play: 'toca som', control_forever: 'repete para sempre', control_repeat: 'repete', control_if: 'testa uma condição',
  control_if_else: 'testa uma condição', data_changevariableby: 'muda uma variável', data_setvariableto: 'define uma variável',
  event_broadcast: 'envia mensagem', sensing_askandwait: 'pergunta ao usuário', control_create_clone_of: 'cria clones',
}

interface Bloco { opcode: string; next: string | null; topLevel?: boolean }
interface Alvo {
  name: string; isStage: boolean; blocks: Record<string, Bloco | unknown[]>
  variables: Record<string, unknown>; lists: Record<string, unknown>; costumes: unknown[]; sounds: unknown[]
}

export function analisarProjetoJson(json: { targets: Alvo[] }): Sb3Evidencias {
  let variaveis = 0, listas = 0, blocosProprios = 0
  const eventosGerais = new Set<string>()
  const sprites: Sb3Sprite[] = json.targets.map((t) => {
    const blocos = Object.values(t.blocks).filter((b): b is Bloco => !Array.isArray(b) && typeof b === 'object')
    const topo = blocos.filter((b) => b.topLevel)
    const eventos = new Set<string>()
    const simulacao: string[] = []
    for (const inicio of topo) {
      if (EVENTOS[inicio.opcode]) { eventos.add(EVENTOS[inicio.opcode]); eventosGerais.add(EVENTOS[inicio.opcode]) }
      const passos: string[] = []
      let atual: Bloco | undefined = inicio
      let guarda = 0
      while (atual?.next && guarda++ < 30) {
        atual = t.blocks[atual.next] as Bloco | undefined
        if (atual && ACOES[atual.opcode] && passos.at(-1) !== ACOES[atual.opcode]) passos.push(ACOES[atual.opcode])
      }
      if (EVENTOS[inicio.opcode] && passos.length) simulacao.push(`${EVENTOS[inicio.opcode][0].toUpperCase()}${EVENTOS[inicio.opcode].slice(1)}: ${passos.slice(0, 6).join(', ')}`)
    }
    variaveis += Object.keys(t.variables ?? {}).length
    listas += Object.keys(t.lists ?? {}).length
    blocosProprios += blocos.filter((b) => b.opcode === 'procedures_definition').length
    return {
      nome: t.isStage ? 'Palco' : t.name,
      scripts: topo.length,
      blocos: blocos.length,
      fantasias: t.costumes?.length ?? 0,
      sons: t.sounds?.length ?? 0,
      eventos: [...eventos],
      simulacao: simulacao.slice(0, 8),
    }
  })
  const soma = (k: 'scripts' | 'blocos' | 'fantasias' | 'sons') => sprites.reduce((a, s) => a + s[k], 0)
  return {
    sprites,
    totais: { sprites: sprites.filter((s) => s.nome !== 'Palco').length, scripts: soma('scripts'), blocos: soma('blocos'), variaveis, listas, fantasias: soma('fantasias'), sons: soma('sons'), blocosProprios },
    eventos: [...eventosGerais],
  }
}

export async function analisarSb3(arquivo: File): Promise<Sb3Evidencias> {
  const dados = new Uint8Array(await arquivo.arrayBuffer())
  const arquivos = await new Promise<Record<string, Uint8Array>>((res, rej) =>
    unzip(dados, { filter: (f) => f.name === 'project.json' }, (err, out) => (err ? rej(new Error('Não consegui abrir o .sb3. O arquivo está corrompido?')) : res(out))),
  )
  const pj = arquivos['project.json']
  if (!pj) throw new Error('O arquivo não tem project.json. É mesmo um projeto Scratch 3?')
  return analisarProjetoJson(JSON.parse(new TextDecoder().decode(pj)))
}
