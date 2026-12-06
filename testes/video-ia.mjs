/**
 * Teste de ponta a ponta da correção do vídeo com IA (Gemini), no programa, contra um Gemini falso local.
 * Uso: npm run build && xvfb-run -a node testes/video-ia.mjs   (SHOTS=<pasta> guarda capturas)
 */
import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { iniciarGeminiFalso, CHAVE_FALSA } from './gemini-falso.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-video-ia-'))
const perfil = path.join(tmp, 'perfil'), pasta = path.join(tmp, 'Dados')
fs.mkdirSync(pasta)
const SHOTS = process.env.SHOTS
const pdf = path.join(tmp, 'trabalho.pdf')
fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
const video = path.join(tmp, 'video do projeto.mp4')
fs.writeFileSync(video, Buffer.alloc(300_000, 1))

let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

// O Gemini falso responde com o nível mais alto em cada critério da rubrica pedida, com momentos
const falso = await iniciarGeminiFalso({
  processamentos: 2,
  resposta: (pedido) => {
    const esquema = pedido.generationConfig?.responseJsonSchema
    if (!esquema) return 'ok'
    const ids = esquema.properties.criterios.items.properties.criterioId.enum
    return JSON.stringify({
      resumo: 'Vídeo bem explicado, com o protótipo funcionando.',
      criterios: ids.map((id) => ({ criterioId: id, nivel: 3, itensAtendidos: [], zerado: false, notaDesempate: 3, justificativa: 'Explica o problema e mostra a solução.', momentos: [{ tempo: '00:42', descricao: 'apresenta o problema' }, { tempo: '02:10', descricao: 'liga o sensor da horta' }] })),
    })
  },
})

const app = await electron.launch({
  args: ['.', '--no-sandbox', ...(process.env.CI || process.platform === 'linux' ? ['--disable-gpu'] : [])],
  env: { ...process.env, IDEATHON_PERFIL: perfil, IDEATHON_GEMINI_URL: falso.url },
})
const foto = async (nome) => SHOTS && w.screenshot({ path: path.join(SHOTS, `${nome}.png`) })
try {
  await app.evaluate(({ dialog, safeStorage }, p) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] })
    // Linux sem chaveiro (CI): o safeStorage não cifra; no teste, aceita o modo de texto
    if (process.platform === 'linux' && !safeStorage.isEncryptionAvailable()) safeStorage.setUsePlainTextEncryption?.(true)
  }, pasta)
  var w = await app.firstWindow()
  w.on('pageerror', (e) => erros.push(e.message))
  await w.setViewportSize({ width: 1280, height: 900 }).catch(() => {})
  const dados = () => JSON.parse(fs.readFileSync(path.join(pasta, 'ideathon-dados.json'), 'utf8'))

  await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
  await w.getByRole('heading', { name: /^Olá/ }).waitFor()

  // Rubrica simples
  await w.getByRole('link', { name: 'Rubricas' }).first().click()
  await w.getByRole('link', { name: 'Nova rubrica' }).click()
  await w.getByText('Começar do zero').click()
  await w.getByLabel('Nome da rubrica').fill('Rubrica do vídeo')
  await w.getByRole('button', { name: 'Criar e abrir editor' }).click()
  await w.getByRole('button', { name: 'Adicionar' }).click()
  await w.getByLabel('Nome do critério').fill('Clareza da explicação')
  await w.getByRole('button', { name: 'Distribuir igualmente' }).click().catch(() => {})
  await w.getByRole('button', { name: 'Salvar rubrica' }).click()
  await w.getByText('Rubrica salva').first().waitFor()

  // Configurações: rubricas e chave do Gemini
  await w.getByRole('link', { name: 'Configurações' }).first().click()
  for (const parte of ['do PDF', 'da Apresentação \\(PPT\\)', 'do Vídeo']) await w.getByRole('combobox', { name: new RegExp(`^Rubrica ${parte}`) }).selectOption({ index: 1 })
  await w.getByRole('button', { name: 'Salvar distribuição' }).click()
  await w.getByText('Distribuição de pontos salva.').waitFor()
  const painel = w.getByTestId('painel-gemini')
  await painel.getByText('sem chave').waitFor()
  await painel.getByLabel('Chave de API do Gemini').fill('isso não é chave')
  await painel.getByRole('button', { name: 'Salvar chave' }).click()
  await w.getByText(/não parece uma chave do Gemini/).first().waitFor()
  await painel.getByLabel('Chave de API do Gemini').fill(CHAVE_FALSA)
  await painel.getByRole('button', { name: 'Salvar chave' }).click()
  await painel.getByText('chave cadastrada').waitFor()
  await painel.getByTestId('situacao-chave-gemini').getByText(/em \d{2}\/\d{2}\/\d{4}/).waitFor()
  // A chave salva nunca volta para a janela: nem no campo, nem na tela, nem pela ponte
  if (await painel.getByLabel('Trocar a chave do Gemini').inputValue()) throw new Error('o campo da chave não foi limpo')
  const situacaoChave = await w.evaluate(() => window.ideathon.iaChaveGemini())
  if (!situacaoChave.cadastrada || !situacaoChave.em || Object.keys(situacaoChave).join() !== 'cadastrada,em') throw new Error('situação da chave inesperada: ' + JSON.stringify(situacaoChave))
  if ((await w.content()).includes(CHAVE_FALSA)) throw new Error('a chave apareceu na janela')
  const config = JSON.parse(fs.readFileSync(path.join(perfil, 'config.json'), 'utf8'))
  if (!config.chaveGemini || (process.platform !== 'linux' && JSON.stringify(config).includes(CHAVE_FALSA))) throw new Error('chave do Gemini não ficou cifrada')
  await painel.getByRole('button', { name: 'Testar chave do Gemini' }).click()
  await w.getByText(/O Gemini respondeu/).first().waitFor()
  await painel.scrollIntoViewIfNeeded()
  await foto('10-configuracoes-gemini')
  passo('Configurações: chave do Gemini validada, cifrada no computador e testada')

  // Projeto com PDF + vídeo no computador
  await w.getByRole('link', { name: 'Projetos' }).first().click()
  await w.getByRole('link', { name: 'Novo projeto' }).first().click()
  await w.getByLabel('Nome do projeto').fill('Horta que conversa')
  await w.getByLabel('PDF (trabalho escrito)').setInputFiles(pdf)
  await w.getByLabel('Arquivo de vídeo').setInputFiles(video)
  await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
  await w.getByRole('heading', { name: 'Horta que conversa' }).waitFor()
  await w.getByRole('button', { name: 'Criar avaliação' }).first().click()
  await w.waitForURL(/revisar/)

  // Vai ao critério do vídeo e pede a correção da IA
  await w.getByRole('button', { name: /^Vídeo, critério 1/ }).click()
  await w.getByRole('button', { name: 'Avaliar Vídeo com IA' }).click()
  const log = w.getByRole('log', { name: 'Andamento da correção' })
  await log.getByText(/Enviando o vídeo ao Gemini/).waitFor()
  await w.getByText(/Sugestão da IA aplicada no Vídeo/).first().waitFor()
  await log.getByText(/Pronto/).waitFor()
  const just = w.getByRole('textbox', { name: /Justificativa/ })
  await just.waitFor()
  const texto = await just.inputValue()
  if (!texto.includes('No vídeo:') || !texto.includes('• 02:10 — liga o sensor da horta')) throw new Error('justificativa sem os momentos do vídeo: ' + texto)
  await foto('11-revisar-video-ia')
  const gen = falso.pedidos.find((p) => p.modelo)
  if (gen.modelo !== 'gemini-3.8-flash') throw new Error('modelo padrão inesperado: ' + gen.modelo)
  if (!falso.pedidos.some((p) => p.metodo === 'DELETE')) throw new Error('vídeo não foi apagado do Google')
  passo('Revisar: Avaliar Vídeo com IA envia o arquivo, mostra o andamento e aplica nível + momentos (MM:SS) na justificativa')

  // O professor confere e salva: a nota só vale aqui
  const h = dados().historico.find((x) => x.acao === 'ia' && x.parte === 'video')
  if (!h || h.modelo !== 'gemini-3.8-flash') throw new Error('histórico da IA no vídeo ausente: ' + JSON.stringify(dados().historico))
  if (dados().avaliacoes[0].partes.video?.notas?.some((n) => n.nivelId)) throw new Error('a sugestão foi gravada sem o professor salvar')
  await w.getByRole('button', { name: 'Salvar', exact: true }).click()
  await w.getByText(/Avaliação salva/).first().waitFor()
  const notasVideo = dados().avaliacoes[0].partes.video.notas
  if (!notasVideo.every((n) => n.nivelId) || !notasVideo[0].justificativa.includes('02:10')) throw new Error('nota do vídeo não salva: ' + JSON.stringify(notasVideo))
  passo('a sugestão só vira nota quando o professor salva; histórico registra o modelo do Gemini')

  // Link do Drive: mensagem clara
  await w.goto(`app://ideathon/projetos/${dados().projetos[0].id}/editar`).catch(() => {})
  await w.getByRole('heading', { name: 'Editar projeto' }).waitFor()
  await w.getByRole('radio', { name: /^Link/ }).check()
  await w.getByLabel('Link do vídeo').fill('https://drive.google.com/file/d/abc/view')
  await w.getByRole('button', { name: 'Salvar alterações' }).click()
  await w.goto(`app://ideathon/avaliacoes/${dados().avaliacoes[0].id}/revisar`).catch(() => {})
  await w.getByRole('button', { name: /^Vídeo, critério 1/ }).click()
  await w.getByRole('button', { name: 'Avaliar Vídeo com IA' }).click()
  await w.getByText(/só assiste links do YouTube/).first().waitFor()
  passo('link do Google Drive: avisa para baixar o vídeo ou usar o YouTube')

  if (erros.length) throw new Error('erros na página: ' + erros.join(' | '))
  console.log(`\n${ok} passos ok`)
} catch (e) {
  await foto('erro-video-ia').catch(() => {})
  throw e
} finally {
  await app.close().catch(() => {})
  await falso.fechar()
}
