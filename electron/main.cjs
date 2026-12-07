/**
 * Processo principal do Ideathon (Electron).
 *
 * - Serve o app (dist/) pelo protocolo app://ideathon, com a mesma CSP do site.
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
const crypto = require('node:crypto')
const ia = require('./ia.cjs')
const gemini = require('./gemini.cjs')
const backup = require('./backup.cjs')
const anexos = require('./anexos.cjs')
const claudeCode = require('./claudeCode.cjs')
const pastaProjetos = require('./pastaProjetos.cjs')
const relatorio = require('./relatorio.cjs')

const ESQUEMA = 'app'
const HOST = 'ideathon'
const DIST = path.join(__dirname, '..', 'dist')
const ARQ_DADOS = 'ideathon-dados.json'
// Nome antigo do programa: só para trazer os dados de quem já usava a versão anterior.
const ANTIGO = { perfil: 'Notamilho', arqDados: 'notamilho-dados.json' }
const EXT_VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv']

// Testes automáticos usam um perfil separado (config e chave da IA).
if (process.env.IDEATHON_PERFIL) app.setPath('userData', process.env.IDEATHON_PERFIL)
else migrarPerfilAntigo()

/**
 * Quem usava a versão com o nome antigo tem a configuração (pasta de dados escolhida e chave da IA)
 * em %APPDATA%\<nome antigo>. Na primeira abertura com o nome novo, copia o necessário para o perfil novo.
 * O "Local State" guarda a chave do Windows que decifra a chave da IA, por isso vem junto.
 */
function migrarPerfilAntigo() {
  try {
    const novo = app.getPath('userData')
    const velho = path.join(app.getPath('appData'), ANTIGO.perfil)
    if (fs.existsSync(path.join(novo, 'config.json')) || !fs.existsSync(path.join(velho, 'config.json'))) return
    fs.mkdirSync(novo, { recursive: true })
    for (const f of ['config.json', 'Local State']) {
      if (fs.existsSync(path.join(velho, f))) fs.copyFileSync(path.join(velho, f), path.join(novo, f))
    }
  } catch { /* sem migração, o programa só pede a pasta de novo */ }
}

/** Renomeia o arquivo de dados com o nome antigo (e a versão .anterior) para o nome novo, se ainda não houver um. */
function migrarArquivoDados(pasta) {
  try {
    const novo = path.join(pasta, ARQ_DADOS), velho = path.join(pasta, ANTIGO.arqDados)
    if (fs.existsSync(novo) || !fs.existsSync(velho)) return
    fs.renameSync(velho, novo)
    if (fs.existsSync(`${velho}.anterior`) && !fs.existsSync(`${novo}.anterior`)) fs.renameSync(`${velho}.anterior`, `${novo}.anterior`)
  } catch { /* fica como está; a leitura avisa se não achar os dados */ }
}

protocol.registerSchemesAsPrivileged([{ scheme: ESQUEMA, privileges: { standard: true, secure: true, supportFetchAPI: true } }])

const instanciaUnica = app.requestSingleInstanceLock()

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
  if (!p || !fs.existsSync(p)) return null
  migrarArquivoDados(p)
  return p
}
function exigirPasta() {
  const p = pastaDados()
  if (!p) throw new Error('A pasta de dados não foi encontrada. Escolha a pasta de novo em Configurações.')
  return p
}

/** Grava sem risco de arquivo pela metade: escreve num temporário e renomeia. Mantém a versão anterior em .anterior. */
async function gravarAtomico(destino, conteudo) {
  const tmp = `${destino}.${process.pid}.tmp`
  await fsp.writeFile(tmp, conteudo)
  if (fs.existsSync(destino)) await fsp.copyFile(destino, `${destino}.anterior`).catch(() => {})
  await fsp.rename(tmp, destino)
}

/* ---------------- Janela ---------------- */

/**
 * O app vem do próprio disco, então o cache do Chromium não ajuda em nada. Se ele ficar velho
 * (outra versão instalada por cima) ou corrompido (programa fechado no meio de uma gravação),
 * a janela pode abrir em branco. Por isso é limpo a cada abertura. Dados e tema não são tocados.
 */
async function limparCacheDoNavegador(ses) {
  await Promise.allSettled([
    ses.clearCache(),
    ses.clearCodeCaches({}),
    ses.clearStorageData({ storages: ['cachestorage', 'serviceworkers', 'shadercache'] }),
  ])
}

let janela = null
async function criarJanela() {
  janela = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600,
    title: 'Ideathon', backgroundColor: '#f7f5ef', show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: true,
    },
  })
  janela.once('ready-to-show', () => janela.show())
  vigiarTelaEmBranco(janela)
  // Links externos (ex.: vídeo no YouTube) abrem no navegador; o app nunca navega para fora.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  janela.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ESQUEMA}://${HOST}/`)) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url) }
  })
  janela.webContents.session.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  await limparCacheDoNavegador(janela.webContents.session)
  const dev = process.env.IDEATHON_DEV_URL
  janela.loadURL(dev || `${ESQUEMA}://${HOST}/`)
}

/**
 * Rede de segurança contra a tela em branco: se a página falhar ao carregar, se o processo dela cair,
 * ou se o app não desenhar nada alguns segundos depois de carregar, limpa o cache e recarrega (uma vez).
 */
function vigiarTelaEmBranco(j) {
  const wc = j.webContents
  let recarregou = false
  const recuperar = async (motivo) => {
    if (recarregou || j.isDestroyed()) return
    recarregou = true
    console.warn(`Ideathon: recarregando a janela (${motivo}).`)
    await limparCacheDoNavegador(wc.session)
    if (!j.isDestroyed()) wc.reloadIgnoringCache()
  }
  // -3 é navegação cancelada (troca de rota antes de terminar): não é erro.
  wc.on('did-fail-load', (_e, codigo, descricao, _url, quadroPrincipal) => { if (quadroPrincipal && codigo !== -3) recuperar(descricao) })
  wc.on('render-process-gone', (_e, d) => recuperar(d.reason))
  wc.on('did-finish-load', () => {
    if (!j.isDestroyed() && !j.isVisible()) j.show()
    setTimeout(async () => {
      if (j.isDestroyed()) return
      const vazia = await wc.executeJavaScript("!document.getElementById('root')?.childElementCount", true).catch(() => false)
      if (vazia) recuperar('a tela ficou vazia')
    }, 8000)
  })
}

function servirApp() {
  protocol.handle(ESQUEMA, async (req) => {
    const url = new URL(req.url)
    if (url.host !== HOST) return new Response('Não encontrado', { status: 404 })
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
    let alvo = path.normalize(path.join(DIST, rel))
    if (!alvo.startsWith(DIST)) return new Response('Proibido', { status: 403 })
    const existe = rel && fs.existsSync(alvo) && !fs.statSync(alvo).isDirectory()
    // Arquivo que não existe (ex.: script de outra versão) é 404, nunca o index.html no lugar dele.
    if (!existe && path.extname(rel)) return new Response('Não encontrado', { status: 404 })
    // Rotas do app (sem extensão) caem no index.html
    if (!existe) alvo = path.join(DIST, 'index.html')
    const resp = await net.fetch(pathToFileURL(alvo).toString())
    const h = new Headers(resp.headers)
    h.set('Cache-Control', 'no-store')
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
    if (!origem.startsWith(`${ESQUEMA}://${HOST}/`) && !(process.env.IDEATHON_DEV_URL && origem.startsWith(process.env.IDEATHON_DEV_URL))) throw new Error('Origem não permitida.')
    return fn(...args)
  })
}

function registrarOperacoes() {
  ipc('pasta:atual', () => pastaDados())
  ipc('pasta:abrir', () => shell.openPath(exigirPasta()))

  /**
   * Escolhe a pasta de dados. Se a pasta nova já tem dados do Ideathon, passa a usá-los.
   * Se está vazia e havia uma pasta anterior, copia os dados atuais para ela.
   */
  ipc('pasta:escolher', async () => {
    const sugestao = pastaDados() ?? path.join(app.getPath('documents'), 'Ideathon')
    const r = await dialog.showOpenDialog(janela, {
      title: 'Escolha onde guardar os dados do Ideathon',
      defaultPath: sugestao, buttonLabel: 'Usar esta pasta',
      properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
    })
    if (r.canceled || !r.filePaths[0]) return null
    const nova = r.filePaths[0]
    await fsp.mkdir(nova, { recursive: true })
    migrarArquivoDados(nova)
    const anterior = pastaDados()
    const jaTemDados = fs.existsSync(path.join(nova, ARQ_DADOS))
    let acao = jaTemDados ? 'abriu' : 'nova'
    if (!jaTemDados && anterior && path.resolve(anterior) !== path.resolve(nova) && fs.existsSync(path.join(anterior, ARQ_DADOS))) {
      await fsp.copyFile(path.join(anterior, ARQ_DADOS), path.join(nova, ARQ_DADOS))
      if (fs.existsSync(path.join(anterior, anexos.PASTA))) await fsp.cp(path.join(anterior, anexos.PASTA), path.join(nova, anexos.PASTA), { recursive: true })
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

  /** "Adicionar pasta de projetos": escolhe a pasta com uma subpasta por projeto e lista o que tem em cada uma. */
  ipc('projetos:lerPasta', async () => {
    const r = await dialog.showOpenDialog(janela, {
      title: 'Escolha a pasta com as pastas dos projetos', buttonLabel: 'Usar esta pasta',
      defaultPath: config.ultimaPastaProjetos && fs.existsSync(config.ultimaPastaProjetos) ? config.ultimaPastaProjetos : app.getPath('documents'),
      properties: ['openDirectory'],
    })
    if (r.canceled || !r.filePaths[0]) return null
    config.ultimaPastaProjetos = path.dirname(r.filePaths[0])
    gravarConfig(config)
    return pastaProjetos.ler(r.filePaths[0])
  })

  ipc('anexo:copiar', (projetoId, tipo, origem) => anexos.copiar(exigirPasta(), projetoId, tipo, origem))
  ipc('anexo:excluir', (projetoId, tipo) => anexos.excluir(exigirPasta(), projetoId, tipo))
  ipc('anexo:excluirProjeto', (projetoId) => anexos.excluirProjeto(exigirPasta(), projetoId))
  ipc('anexo:abrir', async (projetoId, tipo) => {
    const c = anexos.localizar(exigirPasta(), projetoId, tipo)
    if (!c) throw new Error('O arquivo não está mais na pasta de dados.')
    const erro = await shell.openPath(c)
    if (erro) throw new Error(`O Windows não conseguiu abrir o arquivo: ${erro}`)
  })
  ipc('anexo:mostrar', (projetoId, tipo) => { const c = anexos.localizar(exigirPasta(), projetoId, tipo); if (c) shell.showItemInFolder(c) })

  /** Abre o vídeo do projeto no player do Windows. Só aceita arquivos de vídeo (nunca um programa). */
  ipc('video:abrir', async (caminho) => {
    if (typeof caminho !== 'string' || !path.isAbsolute(caminho) || caminho.startsWith('\\\\')) throw new Error('Caminho do vídeo inválido.')
    const ext = path.extname(caminho).slice(1).toLowerCase()
    if (!EXT_VIDEO.includes(ext)) throw new Error('Esse arquivo não é um vídeo.')
    const st = await fsp.stat(caminho).catch(() => null)
    if (!st?.isFile()) throw new Error('O vídeo não foi encontrado nesse caminho. Ele pode ter sido movido ou apagado.')
    const erro = await shell.openPath(caminho)
    if (erro) throw new Error(`O Windows não conseguiu abrir o vídeo: ${erro}`)
  })

  ipc('backup:exportar', async () => {
    const pasta = exigirPasta()
    const hoje = new Date().toISOString().slice(0, 10)
    const r = await dialog.showSaveDialog(janela, {
      title: 'Salvar cópia de segurança', defaultPath: path.join(app.getPath('documents'), `ideathon-backup-${hoje}.zip`),
      filters: [{ name: 'Cópia de segurança do Ideathon', extensions: ['zip'] }],
    })
    if (r.canceled || !r.filePath) return null
    await backup.exportar(pasta, ARQ_DADOS, r.filePath)
    return r.filePath
  })
  ipc('backup:restaurar', async () => {
    const pasta = exigirPasta()
    const r = await dialog.showOpenDialog(janela, {
      title: 'Restaurar cópia de segurança', properties: ['openFile'],
      filters: [{ name: 'Cópia de segurança do Ideathon', extensions: ['zip'] }],
    })
    if (r.canceled || !r.filePaths[0]) return false
    await backup.restaurar(r.filePaths[0], pasta, ARQ_DADOS, [ANTIGO.arqDados])
    return true
  })

  /** "Gerar relatórios" em Avaliações: transforma o HTML do relatório em PDF, pergunta onde salvar e abre o arquivo. */
  ipc('relatorio:pdf', async (html, nomeSugerido) => {
    const pdf = await relatorio.gerarPdf(html)
    const nome = String(nomeSugerido ?? '').replace(/[^\w .-]/g, '').slice(0, 80) || 'relatorio-avaliacoes.pdf'
    const r = await dialog.showSaveDialog(janela, {
      title: 'Salvar relatório em PDF', defaultPath: path.join(app.getPath('documents'), nome.endsWith('.pdf') ? nome : `${nome}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (r.canceled || !r.filePath) return null
    const destino = r.filePath.toLowerCase().endsWith('.pdf') ? r.filePath : `${r.filePath}.pdf`
    await fsp.writeFile(destino, pdf)
    shell.openPath(destino).catch(() => {})
    return destino
  })

  ipc('ia:temChave', () => !!config.chaveIa)
  /** Jeito de usar a IA: 'claude-code' (plano Claude, padrão) ou 'api' (chave). */
  const modoIa = () => (config.modoIa === 'api' ? 'api' : 'claude-code')
  ipc('ia:modo', () => modoIa())
  ipc('ia:definirModo', (modo) => {
    if (modo !== 'api' && modo !== 'claude-code') throw new Error('Modo inválido.')
    config.modoIa = modo
    gravarConfig(config)
    return modo
  })
  ipc('ia:situacaoClaudeCode', () => claudeCode.situacao())
  ipc('ia:cancelar', () => { claudeCode.cancelar(); gemini.cancelar() })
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
  /** Caminho escolhido em Configurações; no Claude Code, o andamento vai para a janela. */
  const via = () => (modoIa() === 'api'
    ? { modo: 'api', chave: chaveIa() }
    : { modo: 'claude-code', aoProgresso: (linha) => { if (janela && !janela.isDestroyed()) janela.webContents.send('ia:progresso', linha) } })
  ipc('ia:testar', async () => ia.testar(chaveIa()))
  ipc('ia:avaliar', async (pedido) => ia.avaliar(via(), pedido, async (projetoId, parte) => {
    const c = anexos.localizar(exigirPasta(), projetoId, parte)
    return c ? { ext: path.extname(c).slice(1).toLowerCase(), bytes: await fsp.readFile(c) } : null
  }))
  ipc('ia:importarRubrica', async (pedido) => ia.importarRubrica(via(), pedido))
  ipc('ia:desempatar', async (pedido) => ia.desempatar(via(), pedido))

  /*
   * Vídeo: Gemini (Google). Várias chaves, cada uma cifrada com safeStorage, com apelido e data.
   * As chaves nunca voltam para a janela: o app só recebe apelido, data e um id para remover/testar.
   */
  const MAX_CHAVES_GEMINI = 10
  const chavesGemini = () => {
    // Formato antigo (uma chave só): vira a primeira da lista
    if (config.chaveGemini) {
      config.chavesGemini = [{ id: crypto.randomUUID(), apelido: 'Chave 1', cifrada: config.chaveGemini, em: config.chaveGeminiEm ?? new Date().toISOString() }, ...(config.chavesGemini ?? [])]
      delete config.chaveGemini; delete config.chaveGeminiEm
      gravarConfig(config)
    }
    return Array.isArray(config.chavesGemini) ? config.chavesGemini : []
  }
  const listaPublicaGemini = () => chavesGemini().map(({ id, apelido, em }) => ({ id, apelido, em }))
  const decifrar = (k) => safeStorage.decryptString(Buffer.from(k.cifrada, 'base64'))
  ipc('ia:chavesGemini', () => listaPublicaGemini())
  ipc('ia:adicionarChaveGemini', (apelido, chave) => {
    const a = String(apelido ?? '').trim().replace(/\s+/g, ' ')
    const c = String(chave ?? '').trim()
    const lista = chavesGemini()
    if (lista.length >= MAX_CHAVES_GEMINI) throw new Error(`Dá para guardar até ${MAX_CHAVES_GEMINI} chaves. Remova uma antes de adicionar outra.`)
    if (!a || a.length > 40) throw new Error('Dê um apelido à chave (até 40 letras), por exemplo "Conta da escola".')
    if (lista.some((k) => k.apelido.toLowerCase() === a.toLowerCase())) throw new Error(`Já existe uma chave chamada "${a}". Use outro apelido.`)
    if (!/^[A-Za-z0-9_.-]{30,200}$/.test(c)) throw new Error('A chave não parece uma chave do Gemini (crie em aistudio.google.com → Get API key; costuma começar com AIza).')
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Este computador não permite guardar a chave com segurança.')
    const repetida = lista.find((k) => { try { return decifrar(k) === c } catch { return false } })
    if (repetida) throw new Error(`Essa chave já está cadastrada, com o apelido "${repetida.apelido}".`)
    config.chavesGemini = [...lista, { id: crypto.randomUUID(), apelido: a, cifrada: safeStorage.encryptString(c).toString('base64'), em: new Date().toISOString() }]
    gravarConfig(config)
    return listaPublicaGemini()
  })
  ipc('ia:removerChaveGemini', (id) => {
    config.chavesGemini = chavesGemini().filter((k) => k.id !== id)
    gravarConfig(config)
    return listaPublicaGemini()
  })
  /** Chaves decifradas, na ordem de cadastro (só aqui no processo principal). */
  const chavesDecifradas = () => {
    const lista = chavesGemini()
    if (!lista.length) throw new Error('Cadastre uma chave do Gemini em Configurações para a IA avaliar o vídeo.')
    return lista.map((k) => ({ apelido: k.apelido, chave: decifrar(k) }))
  }
  const modeloGemini = () => config.modeloGemini || gemini.MODELO_PADRAO
  ipc('ia:modeloGemini', () => modeloGemini())
  ipc('ia:definirModeloGemini', (modelo) => {
    const m = String(modelo ?? '').trim()
    if (m && !/^[a-z0-9][a-z0-9.-]{2,80}$/.test(m)) throw new Error('Nome de modelo inválido (ex.: gemini-3.8-flash).')
    if (m && m !== gemini.MODELO_PADRAO) config.modeloGemini = m; else delete config.modeloGemini
    gravarConfig(config)
    return modeloGemini()
  })
  // Só nos testes automáticos: servidor falso do Gemini no próprio computador
  const urlGeminiTeste = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.IDEATHON_GEMINI_URL ?? '') ? { baseUrl: process.env.IDEATHON_GEMINI_URL } : undefined
  ipc('ia:testarGemini', async (id) => {
    const k = chavesGemini().find((x) => x.id === id)
    if (!k) throw new Error('Chave não encontrada.')
    return gemini.testar(decifrar(k), modeloGemini(), urlGeminiTeste ? { httpOptions: urlGeminiTeste } : undefined)
  })
  ipc('ia:avaliarVideo', async (pedido) => gemini.avaliarVideo({
    chaves: chavesDecifradas(), modelo: modeloGemini(), httpOptions: urlGeminiTeste,
    ...(urlGeminiTeste ? { esperas: [50, 50, 50, 50] } : {}),
    aoProgresso: (linha) => { if (janela && !janela.isDestroyed()) janela.webContents.send('ia:progresso', linha) },
  }, pedido))

  ipc('app:versao', () => app.getVersion())
}

app.on('window-all-closed', () => app.quit())

// Se o programa já está aberto, só traz a janela dele para a frente (esta cópia fecha sem abrir nada).
if (!instanciaUnica) app.quit()
else {
  app.on('second-instance', () => { if (janela) { if (janela.isMinimized()) janela.restore(); janela.focus() } })
  app.whenReady().then(async () => {
    config = lerConfig()
    if (!process.env.IDEATHON_DEV_URL) Menu.setApplicationMenu(null)
    servirApp()
    registrarOperacoes()
    await criarJanela()
  })
}
