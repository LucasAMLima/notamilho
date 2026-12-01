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
      nome: t.isStage ? 'Palco' : String(t.name ?? 'Ator').slice(0, 100),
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

/** Limite do project.json descompactado: projetos grandes ficam bem abaixo; acima disso é suspeito (zip bomb). */
const MAX_PROJECT_JSON = 32 * 1024 * 1024

export async function analisarSb3(arquivo: File): Promise<Sb3Evidencias> {
  const dados = new Uint8Array(await arquivo.arrayBuffer())
  // Confere o conteúdo, não só a extensão: todo .sb3 é um zip (começa com "PK\x03\x04").
  if (dados.length < 4 || dados[0] !== 0x50 || dados[1] !== 0x4b || dados[2] !== 0x03 || dados[3] !== 0x04) {
    throw new Error('Este arquivo não é um .sb3 válido.')
  }
  let grandeDemais = false
  const arquivos = await new Promise<Record<string, Uint8Array>>((res, rej) =>
    unzip(dados, {
      filter: (f) => {
        if (f.name !== 'project.json') return false
        if (f.originalSize > MAX_PROJECT_JSON) { grandeDemais = true; return false }
        return true
      },
    }, (err, out) => (err ? rej(new Error('Não consegui abrir o .sb3. O arquivo está corrompido?')) : res(out))),
  )
  if (grandeDemais) throw new Error('O project.json deste .sb3 é grande demais para analisar.')
  const pj = arquivos['project.json']
  if (!pj) throw new Error('O arquivo não tem project.json. É mesmo um projeto Scratch 3?')
  // Defesa extra: o tamanho declarado no zip pode mentir.
  if (pj.length > MAX_PROJECT_JSON) throw new Error('O project.json deste .sb3 é grande demais para analisar.')
  let json: unknown
  try { json = JSON.parse(new TextDecoder().decode(pj)) } catch { throw new Error('O project.json do .sb3 está corrompido.') }
  if (!formatoValido(json)) throw new Error('O project.json não tem o formato do Scratch 3.')
  return analisarProjetoJson(json)
}

/** Confere a forma mínima do project.json antes de confiar nele. */
function formatoValido(j: unknown): j is { targets: Alvo[] } {
  if (!j || typeof j !== 'object' || !Array.isArray((j as { targets?: unknown }).targets)) return false
  const alvos = (j as { targets: unknown[] }).targets
  return alvos.length <= 1000 && alvos.every((t) => !!t && typeof t === 'object' && typeof (t as Alvo).blocks === 'object' && (t as Alvo).blocks !== null)
}
