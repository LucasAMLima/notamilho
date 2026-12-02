/**
 * Processo principal do Notamilho (Electron).
 *
 * - Serve o app (dist/) pelo protocolo app://notamilho, com a mesma CSP do site.
 * - Guarda os dados numa pasta escolhida pelo usuário (config em userData).
 * - Expõe ao app só as operações abaixo, via preload (contextIsolation + sandbox).
 * - Chama a API da IA daqui, com a chave guardada cifrada no computador.
 */
const { app, BrowserWindow, dialog, ipcMain, net, protocol, safeStorage, shell, Menu } = require('electron')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { CSP } = require('./csp.cjs')
const ia = require('./ia.cjs')
const backup = require('./backup.cjs')

const ESQUEMA = 'app'
const HOST = 'notamilho'
const DIST = path.join(__dirname, '..', 'dist')
const ARQ_DADOS = 'notamilho-dados.json'
const PASTA_SB3 = 'arquivos-sb3'
const ID_OK = /^[A-Za-z0-9_-]{1,64}$/

// Testes automáticos usam um perfil separado (config e chave da IA).
if (process.env.NOTAMILHO_PERFIL) app.setPath('userData', process.env.NOTAMILHO_PERFIL)

protocol.registerSchemesAsPrivileged([{ scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true } }])

if (!app.requestSingleInstanceLock()) app.quit()

/* ---------------- Configuração (fica no perfil do Windows, não na pasta de dados) ---------------- */

const arqConfig = () => path.join(app.getPath('userData'), 'config.json')
function lerConfig() {
  try { return JSON.parse(fs.readFileSync(arqConfig(), 'utf8')) } catch { return {} }
}
function gravarConfig(c) {
  fs.mkdirSync(path.dirname(arqConfig()), { recursive: true })
  fs.writeFileSync(arqConfig(), JSON.stringify(c, null, 2))
}
let config = {}

function pastaDados() {
  const p = config.pasta
  return p && fs.existsSync(p) ? p : null
}
function exigirPasta() {
  const p = pastaDados()
  if (!p) throw new Error('A pasta de dados não foi encontrada. Escolha a pasta de novo em Configurações.')
  return p
}
const caminhoSb3 = (id) => {
  if (!ID_OK.test(String(id))) throw new Error('Identificador inválido.')
  return path.join(exigirPasta(), PASTA_SB3, `${id}.sb3`)
}

/** Grava sem risco de arquivo pela metade: escreve num temporário e renomeia. Mantém a versão anterior em .anterior. */
async function gravarAtomico(destino, conteudo) {
  const tmp = `${destino}.${process.pid}.tmp`
  await fsp.writeFile(tmp, conteudo)
  if (fs.existsSync(destino)) await fsp.copyFile(destino, `${destino}.anterior`).catch(() => {})
  await fsp.rename(tmp, destino)
}

/* ---------------- Janela ---------------- */

let janela = null
function criarJanela() {
  janela = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600,
    title: 'Notamilho', backgroundColor: '#f7f5ef', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: true,
    },
  })
  janela.once('ready-to-show', () => janela.show())
  // Links externos (GitHub, Scratch) abrem no navegador; o app nunca navega para fora.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  janela.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ESQUEMA}://${HOST}/`)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url) }
  })
  janela.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  const dev = process.env.NOTAMILHO_DEV_URL
  janela.loadURL(dev || `${ESQUEMA}://${HOST}/`)
}

function servirApp() {
  protocol.handle(ESQUEMA, async (req) => {
    const url = new URL(req.url)
    if (url.host !== HOST) return new Response('Não encontrado', { status: 404 })
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    let alvo = path.normalize(path.join(DIST, rel))
    if (!alvo.startsWith(DIST)) return new Response('Proibido', { status: 403 })
    // Rotas do app (sem extensão) caem no index.html
    if (!rel || !fs.existsSync(alvo) || fs.statSync(alvo).isDirectory()) alvo = path.join(DIST, 'index.html')
    const resp = await net.fetch(pathToFileURL(alvo).toString())
    const h = new Headers(resp.headers)
    h.set('Content-Security-Policy', CSP)
    h.set('X-Content-Type-Options', 'nosniff')
    return new Response(resp.body, { status: resp.status, headers: h })
  })
}

/* ---------------- Operações expostas ao app ---------------- */

function ipc(canal, fn) {
  ipcMain.handle(canal, async (evento, ...args) => {
    // Só a janela do próprio app pode chamar.
    const origem = evento.senderFrame?.url ?? ''
    if (!origem.startsWith(`${ESQUEMA}://${HOST}/`) && !(process.env.NOTAMILHO_DEV_URL && origem.startsWith(process.env.NOTAMILHO_DEV_URL))) throw new Error('Origem não permitida.')
    return fn(...args)
  })
}

function registrarOperacoes() {
  ipc('pasta:atual', () => pastaDados())
  ipc('pasta:abrir', () => shell.openPath(exigirPasta()))

  /**
   * Escolhe a pasta de dados. Se a pasta nova já tem dados do Notamilho, passa a usá-los.
   * Se está vazia e havia uma pasta anterior, copia os dados atuais para ela.
   */
  ipc('pasta:escolher', async () => {
    const sugestao = pastaDados() ?? path.join(app.getPath('documents'), 'Notamilho')
    const r = await dialog.showOpenDialog(janela, {
      title: 'Escolha onde guardar os dados do Notamilho',
      defaultPath: sugestao, buttonLabel: 'Usar esta pasta',
      properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
    })
    if (r.canceled || !r.filePaths[0]) return null
    const nova = r.filePaths[0]
    await fsp.mkdir(path.join(nova, PASTA_SB3), { recursive: true })
    const anterior = pastaDados()
    const jaTemDados = fs.existsSync(path.join(nova, ARQ_DADOS))
    let acao = jaTemDados ? 'abriu' : 'nova'
    if (!jaTemDados && anterior && path.resolve(anterior) !== path.resolve(nova) && fs.existsSync(path.join(anterior, ARQ_DADOS))) {
      await fsp.copyFile(path.join(anterior, ARQ_DADOS), path.join(nova, ARQ_DADOS))
      const sb3s = await fsp.readdir(path.join(anterior, PASTA_SB3)).catch(() => [])
      for (const f of sb3s) if (f.endsWith('.sb3')) await fsp.copyFile(path.join(anterior, PASTA_SB3, f), path.join(nova, PASTA_SB3, f))
      acao = 'copiou'
    }
    config.pasta = nova
    gravarConfig(config)
    return { pasta: nova, acao }
  })

  ipc('dados:ler', async () => {
    const arq = path.join(exigirPasta(), ARQ_DADOS)
    try { return await fsp.readFile(arq, 'utf8') } catch (e) { if (e.code === 'ENOENT') return null; throw e }
  })
  ipc('dados:gravar', async (json) => {
    if (typeof json !== 'string' || json.length > 200 * 1024 * 1024) throw new Error('Dados inválidos.')
    JSON.parse(json) // nunca grava algo que não leia de volta
    await gravarAtomico(path.join(exigirPasta(), ARQ_DADOS), json)
  })

  ipc('sb3:gravar', async (id, bytes) => {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength > 100 * 1024 * 1024) throw new Error('Arquivo inválido.')
    const destino = caminhoSb3(id)
    await fsp.mkdir(path.dirname(destino), { recursive: true })
    await gravarAtomico(destino, bytes)
  })
  ipc('sb3:ler', async (id) => {
    try { return new Uint8Array(await fsp.readFile(caminhoSb3(id))) } catch (e) { if (e.code === 'ENOENT') return null; throw e }
  })
  ipc('sb3:excluir', async (id) => { await fsp.rm(caminhoSb3(id), { force: true }) })
  ipc('sb3:mostrar', (id) => { const c = caminhoSb3(id); if (fs.existsSync(c)) shell.showItemInFolder(c) })

  ipc('backup:exportar', async () => {
    const pasta = exigirPasta()
    const hoje = new Date().toISOString().slice(0, 10)
    const r = await dialog.showSaveDialog(janela, {
      title: 'Salvar cópia de segurança', defaultPath: path.join(app.getPath('documents'), `notamilho-backup-${hoje}.zip`),
      filters: [{ name: 'Cópia de segurança do Notamilho', extensions: ['zip'] }],
    })
    if (r.canceled || !r.filePath) return null
    await backup.exportar(pasta, ARQ_DADOS, PASTA_SB3, r.filePath)
    return r.filePath
  })
  ipc('backup:restaurar', async () => {
    const pasta = exigirPasta()
    const r = await dialog.showOpenDialog(janela, {
      title: 'Restaurar cópia de segurança', properties: ['openFile'],
      filters: [{ name: 'Cópia de segurança do Notamilho', extensions: ['zip'] }],
    })
    if (r.canceled || !r.filePaths[0]) return false
    await backup.restaurar(r.filePaths[0], pasta, ARQ_DADOS, PASTA_SB3)
    return true
  })

  ipc('ia:temChave', () => !!config.chaveIa)
  ipc('ia:salvarChave', (chave) => {
    const c = String(chave ?? '').trim()
    if (!c) { delete config.chaveIa; gravarConfig(config); return false }
    if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(c)) throw new Error('A chave não parece uma chave da Anthropic (começa com sk-ant-).')
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este computador não permite guardar a chave com segurança.')
    config.chaveIa = safeStorage.encryptString(c).toString('base64')
    gravarConfig(config)
    return true
  })
  const chaveIa = () => {
    if (!config.chaveIa) throw new Error('Cadastre a chave da IA em Configurações para usar a correção automática.')
    return safeStorage.decryptString(Buffer.from(config.chaveIa, 'base64'))
  }
  ipc('ia:testar', async () => ia.testar(chaveIa()))
  ipc('ia:avaliar', async (pedido) => ia.avaliar(chaveIa(), pedido, async (id) => {
    try { return new Uint8Array(await fsp.readFile(caminhoSb3(id))) } catch { return null }
  }))
  ipc('ia:importarRubrica', async (pedido) => ia.importarRubrica(chaveIa(), pedido))

  ipc('app:versao', () => app.getVersion())
}

app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus() } })
app.on('window-all-closed', () => app.quit())

app.whenReady().then(() => {
  config = lerConfig()
  if (!process.env.NOTAMILHO_DEV_URL) Menu.setApplicationMenu(null)
  servirApp()
  registrarOperacoes()
  criarJanela()
})
