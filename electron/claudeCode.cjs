/**
 * Correção com o plano Claude (Pro/Max) usando o Claude Code instalado no computador.
 *
 * O Notamilho roda o Claude Code em modo não interativo (`claude -p`), numa pasta
 * temporária com só os arquivos necessários (rubrica e a parte do projeto), com
 * apenas a ferramenta de leitura (Read) liberada e sem MCP, plugins ou configurações
 * do usuário. A resposta sai em JSON validado pelo esquema (--json-schema).
 * O andamento é lido linha a linha (stream-json) e mostrado na janela do app.
 */
const { spawn, execFile } = require('node:child_process')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')

const WINDOWS = process.platform === 'win32'
const LIMITE_TEMPO = 15 * 60 * 1000

/* ---------------- Encontrar o Claude Code ---------------- */

/** Comando para rodar o Claude Code: {arquivo, prefixo, shell} ou null se não estiver instalado. */
function localizar() {
  // Testes automáticos: um script .js no lugar do Claude Code, rodado pelo Node do próprio Electron.
  const falso = process.env.NOTAMILHO_CLAUDE_JS
  if (falso) return { arquivo: process.execPath, prefixo: [falso], shell: false, env: { ELECTRON_RUN_AS_NODE: '1' }, mostrar: falso }
  const casa = os.homedir()
  const pastasPath = (process.env.PATH ?? process.env.Path ?? '').split(path.delimiter).filter(Boolean)
  const nomes = WINDOWS ? ['claude.exe', 'claude.cmd'] : ['claude']
  const extras = WINDOWS
    ? [path.join(casa, '.local', 'bin'), path.join(process.env.APPDATA ?? path.join(casa, 'AppData', 'Roaming'), 'npm')]
    : [path.join(casa, '.local', 'bin'), path.join(casa, '.claude', 'local'), '/usr/local/bin', '/opt/homebrew/bin']
  // Primeiro o executável nativo (.exe), depois o atalho do npm (.cmd)
  for (const nome of nomes) {
    for (const dir of [...extras, ...pastasPath]) {
      const c = path.join(dir, nome)
      try { if (fs.statSync(c).isFile()) return { arquivo: c, prefixo: [], shell: WINDOWS && nome.endsWith('.cmd'), env: {}, mostrar: c } } catch { /* segue */ }
    }
  }
  return null
}

/**
 * Aspas no padrão do Windows (para o .cmd do npm, que precisa do cmd.exe).
 * Os argumentos que passamos são fixos ou JSON com caracteres seguros (ver esquemaSeguro).
 */
const aspasWin = (a) => `"${String(a).replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, '$1$1')}"`

function iniciar(cmd, args, opcoes = {}) {
  const env = { ...process.env, ...cmd.env, CLAUDE_CODE_ENTRYPOINT: 'notamilho' }
  delete env.ANTHROPIC_API_KEY // usa o login do plano, nunca uma chave solta no ambiente
  const todos = [...cmd.prefixo, ...args]
  if (cmd.shell) {
    return spawn(aspasWin(cmd.arquivo), todos.map(aspasWin), { ...opcoes, env, shell: true, windowsHide: true, windowsVerbatimArguments: true })
  }
  return spawn(cmd.arquivo, todos, { ...opcoes, env, windowsHide: true })
}

/** Roda um comando curto e devolve a saída (para versão e login). */
function rodarCurto(cmd, args, ms = 20000) {
  return new Promise((resolve) => {
    let saida = '', erro = ''
    const p = iniciar(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const t = setTimeout(() => { matar(p); resolve({ codigo: -1, saida, erro: 'tempo esgotado' }) }, ms)
    p.stdout.on('data', (d) => { saida += d })
    p.stderr.on('data', (d) => { erro += d })
    p.on('error', (e) => { clearTimeout(t); resolve({ codigo: -1, saida, erro: e.message }) })
    p.on('close', (codigo) => { clearTimeout(t); resolve({ codigo, saida, erro }) })
  })
}

function matar(p) {
  if (!p || p.exitCode !== null) return
  if (WINDOWS && p.pid) execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], () => {})
  else p.kill('SIGTERM')
}

/** Situação do Claude Code neste computador. */
exports.situacao = async () => {
  const cmd = localizar()
  if (!cmd) return { instalado: false, logado: false, versao: null, caminho: null, metodo: null }
  const v = await rodarCurto(cmd, ['--version'])
  const versao = (v.saida.match(/\d+\.\d+\.\d+/) ?? [null])[0]
  if (v.codigo !== 0 && !versao) return { instalado: false, logado: false, versao: null, caminho: cmd.mostrar, metodo: null, erro: (v.erro || v.saida).slice(0, 300) }
  const a = await rodarCurto(cmd, ['auth', 'status', '--json'])
  let logado = false, metodo = null
  try { const j = JSON.parse(a.saida); logado = !!j.loggedIn; metodo = j.authMethod ?? null } catch { /* versão antiga sem auth status */ }
  return { instalado: true, logado, versao, caminho: cmd.mostrar, metodo }
}

/* ---------------- Rodar uma correção ---------------- */

/** IDs no esquema ficam restritos a letras, números, _ e - (seguros na linha de comando do Windows). */
const SEGURO = /^[A-Za-z0-9_-]{1,80}$/
function esquemaSeguro(esquema) {
  const json = JSON.stringify(esquema, (k, v) => (k === 'enum' && Array.isArray(v) && v.some((x) => typeof x === 'string' && !SEGURO.test(x)) ? undefined : v))
  if (/[^A-Za-z0-9_\-{}[\]":,. ]/.test(json)) throw new Error('A rubrica tem identificadores com caracteres inesperados.')
  return json
}

let atual = null

exports.cancelar = () => {
  if (atual) { atual.cancelado = true; matar(atual.processo) }
}

const nomeCurto = (p) => (typeof p === 'string' ? path.basename(p) : '')

/** Traduz um evento do stream-json do Claude Code numa linha legível para o painel. */
function descrever(ev) {
  if (ev.type === 'system' && ev.subtype === 'init') return { tipo: 'info', texto: `Claude Code iniciado${ev.model ? ` (modelo ${ev.model})` : ''}.` }
  if (ev.type === 'assistant') {
    const linhas = []
    for (const b of ev.message?.content ?? []) {
      if (b.type === 'text' && b.text?.trim()) linhas.push({ tipo: 'texto', texto: b.text.trim() })
      else if (b.type === 'thinking' && b.thinking?.trim()) linhas.push({ tipo: 'pensando', texto: b.thinking.trim() })
      else if (b.type === 'tool_use' && b.name === 'Read') linhas.push({ tipo: 'ferramenta', texto: `Lendo ${nomeCurto(b.input?.file_path)}${b.input?.pages ? ` (páginas ${b.input.pages})` : ''}…` })
      else if (b.type === 'tool_use' && b.name === 'StructuredOutput') linhas.push({ tipo: 'ferramenta', texto: 'Entregando a nota…' })
      else if (b.type === 'tool_use') linhas.push({ tipo: 'ferramenta', texto: `Usando ${b.name}…` })
    }
    return linhas
  }
  if (ev.type === 'rate_limit_event' && ev.rate_limit_info?.status && ev.rate_limit_info.status !== 'allowed') {
    return { tipo: 'aviso', texto: 'O limite de uso do seu plano Claude está perto do fim ou foi atingido.' }
  }
  return null
}

/**
 * Faz um pedido ao Claude Code e devolve o JSON estruturado.
 * @param {{prompt: string, arquivos: {nome: string, bytes: Buffer|string}[], esquema: object, aoProgresso?: (l: {tipo: string, texto: string}) => void}} p
 */
exports.pedirJson = async ({ prompt, arquivos, esquema, aoProgresso = () => {} }) => {
  if (atual) throw new Error('Já existe uma correção com o Claude Code em andamento. Espere terminar ou cancele.')
  const cmd = localizar()
  if (!cmd) throw new Error('O Claude Code não foi encontrado neste computador. Veja em Configurações como instalar.')
  const json = esquemaSeguro(esquema)
  const pasta = await fsp.mkdtemp(path.join(os.tmpdir(), 'notamilho-correcao-'))
  const estado = { processo: null, cancelado: false }
  atual = estado
  try {
    for (const a of arquivos) await fsp.writeFile(path.join(pasta, a.nome), a.bytes)
    aoProgresso({ tipo: 'info', texto: arquivos.length ? `Preparando os arquivos: ${arquivos.map((a) => a.nome).join(', ')}.` : 'Preparando o pedido.' })
    const args = [
      '-p', '--output-format', 'stream-json', '--verbose',
      '--tools', 'Read', '--allowedTools', 'Read', '--permission-mode', 'default',
      '--json-schema', json,
      '--strict-mcp-config', '--safe-mode', '--no-session-persistence', '--setting-sources', '',
    ]
    return await new Promise((resolve, reject) => {
      const p = iniciar(cmd, args, { cwd: pasta, stdio: ['pipe', 'pipe', 'pipe'] })
      estado.processo = p
      let resto = '', erro = '', resultado = null, modelo = null
      const limite = setTimeout(() => { estado.tempo = true; matar(p) }, LIMITE_TEMPO)
      p.stdout.setEncoding('utf8')
      p.stdout.on('data', (d) => {
        resto += d
        let i
        while ((i = resto.indexOf('\n')) >= 0) {
          const linha = resto.slice(0, i).trim()
          resto = resto.slice(i + 1)
          if (!linha) continue
          let ev
          try { ev = JSON.parse(linha) } catch { continue }
          if (ev.type === 'system' && ev.subtype === 'init') modelo = ev.model ?? null
          if (ev.type === 'result') { resultado = ev; continue }
          const l = descrever(ev)
          for (const x of [l].flat().filter(Boolean)) aoProgresso({ tipo: x.tipo, texto: x.texto.slice(0, 4000) })
        }
      })
      p.stderr.on('data', (d) => { erro = (erro + d).slice(-4000) })
      p.on('error', (e) => { clearTimeout(limite); reject(new Error(`Não consegui abrir o Claude Code: ${e.message}`)) })
      p.on('close', (codigo) => {
        clearTimeout(limite)
        if (estado.cancelado) return reject(new Error('Correção cancelada.'))
        if (estado.tempo) return reject(new Error('O Claude Code passou de 15 minutos e foi interrompido. Tente de novo.'))
        if (resultado && !resultado.is_error && resultado.structured_output) {
          aoProgresso({ tipo: 'ok', texto: 'Nota entregue.' })
          return resolve({ dados: resultado.structured_output, modelo: `Claude Code${modelo ? ` · ${modelo}` : ''}` })
        }
        const texto = String(resultado?.result ?? erro ?? '').trim()
        if (/git-bash|git bash/i.test(erro)) return reject(new Error('O Claude Code pediu o Git para Windows. Instale em git-scm.com e tente de novo.'))
        if (/unknown option|opção desconhecida/i.test(erro)) return reject(new Error('Seu Claude Code está desatualizado. No PowerShell, rode: claude update'))
        if (/log ?in|login|not logged|authenticat/i.test(texto + erro)) return reject(new Error('O Claude Code não está conectado à sua conta. No PowerShell, rode: claude auth login'))
        if (/limit|usage/i.test(texto)) return reject(new Error(`O Claude Code parou por limite de uso do plano: ${texto.slice(0, 300)}`))
        reject(new Error(`O Claude Code não devolveu a nota${codigo ? ` (código ${codigo})` : ''}.${texto ? ` ${texto.slice(0, 400)}` : ''}`))
      })
      p.stdin.end(prompt, 'utf8')
    })
  } finally {
    atual = null
    await fsp.rm(pasta, { recursive: true, force: true }).catch(() => {})
  }
}
