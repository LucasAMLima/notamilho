/**
 * Teste de ponta a ponta do desempate no Ranking (Electron), com um Claude Code falso (testes/claude-falso.cjs).
 * Confere: grupo de empate na tela, pedido ao Claude só com os relatórios (texto) e a rubrica,
 * professor muda a ordem, notas ajustadas sem empate, "Critério desempate" no relatório e no CSV,
 * e o desempate desfeito quando a nota da rubrica muda.
 * Uso: npm run build && xvfb-run -a node testes/desempate.mjs   (no Windows: node testes/desempate.mjs)
 */
import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-desempate-'))
const perfil = path.join(tmp, 'perfil'), dadosDir = path.join(tmp, 'Dados Ideathon')
fs.mkdirSync(dadosDir)
const logClaude = path.join(tmp, 'claude-pedido.json')
const SHOTS = process.env.IDEATHON_SHOTS
const falha = (m) => { throw new Error(m) }
let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

const nivel = (n) => ({ id: `n${n}`, nivel: n, pontos: n * 10, descricao: ['Inicial', 'Básico', 'Bom', 'Pleno'][n], regra: '', itens: [] })
const rubrica = { id: 'r1', nome: 'Rubrica teste', descricao: '', versao: '1', ativa: true, criterios: [
  { id: 'c1', nome: 'Clareza', foco: 'Explica a ideia com clareza', peso: 1, ordem: 1, desempate: false, permiteZerar: false, condicaoZerar: '', niveis: [0, 1, 2, 3].map(nivel) },
] }
const anexo = { nome: 'trabalho.pdf', ext: 'pdf', tamanho: 10, em: '2026-01-01T00:00:00.000Z' }
const video = { tipo: 'link', endereco: 'https://youtu.be/teste', nome: '', em: '2026-01-01T00:00:00.000Z' }
const t = (i) => `2026-01-0${i}T00:00:00.000Z`
const projeto = (id, nome, i) => ({ id, nomeProjeto: nome, nomeEstudante: '', nre: '', anoEscolar: 6, pdf: anexo, ppt: null, video, status: 'revisado', criadoPor: '', criadoEm: t(i) })
const parte = (nivelId, just) => ({ rubricaId: 'r1', notas: [{ criterioId: 'c1', nivelId, itensMarcados: [], zerado: false, notaLivre: null, justificativa: just }] })
const avaliacao = (id, projetoId, i, nivelId, notaFinal, just) => ({
  id, projetoId, status: 'revisado', notaFinal, resumo: `Resumo de ${projetoId}.`, revisadoHumanamente: true,
  partes: { pdf: parte(nivelId, `PDF ${just}`), video: parte(nivelId, `Vídeo ${just}`) }, distribuicao: { pdf: 50, video: 50 },
  criadoPor: '', revisadoPor: 'Teste', criadoEm: t(i), atualizadoEm: t(i),
})
fs.writeFileSync(path.join(dadosDir, 'ideathon-dados.json'), JSON.stringify({
  versao: 1, avaliador: 'Teste', rubricas: [rubrica],
  configuracao: { cenarios: {}, rubricas: { pdf: 'r1', ppt: 'r1', video: 'r1' } },
  projetos: [projeto('pA', 'Projeto A', 1), projeto('pB', 'Projeto B', 2), projeto('pC', 'Projeto C', 3), projeto('pD', 'Projeto D', 4), projeto('pE', 'Projeto E', 5)],
  avaliacoes: [
    avaliacao('aA', 'pA', 1, 'n2', 66.6, 'explica bem a horta.'),
    avaliacao('aB', 'pB', 2, 'n2', 66.6, 'mostra a coleta de dados.'),
    avaliacao('aC', 'pC', 3, 'n2', 66.6, 'tem sensores funcionando.'),
    avaliacao('aD', 'pD', 4, 'n3', 100, 'completo.'),
    avaliacao('aE', 'pE', 5, 'n1', 33.4, 'incompleto.'),
  ],
  historico: [],
}))

const app = await electron.launch({
  args: ['.', '--no-sandbox', '--disable-gpu'],
  env: { ...process.env, IDEATHON_PERFIL: perfil, IDEATHON_CLAUDE_JS: path.resolve('testes/claude-falso.cjs'), IDEATHON_CLAUDE_LOG: logClaude },
})
await app.evaluate(({ dialog }, d) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] }) }, dadosDir)
const w = await app.firstWindow()
w.on('pageerror', (e) => erros.push(e.message))
w.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
await w.setViewportSize({ width: 1280, height: 900 }).catch(() => {})
const dados = () => JSON.parse(fs.readFileSync(path.join(dadosDir, 'ideathon-dados.json'), 'utf8'))
const foto = async (nome) => SHOTS && w.screenshot({ path: path.join(SHOTS, `${nome}.png`), fullPage: true })

try {
  await w.getByRole('heading', { name: 'Boas-vindas ao Ideathon' }).waitFor()
  await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
  await w.getByRole('link', { name: 'Ranking' }).first().click()
  await w.getByRole('heading', { name: 'Ranking' }).waitFor()
  const grupo = w.locator('[data-grupo-empate]')
  await grupo.getByText('3 projetos empatados com 66,6 pontos').waitFor()
  if ((await grupo.count()) !== 1) falha('esperava um grupo de empate')
  passo('ranking mostra o grupo de 3 projetos empatados com 66,6')
  await foto('ranking-empate')

  await grupo.getByRole('button', { name: 'Desempatar com IA' }).click()
  await grupo.getByRole('button', { name: 'Aplicar desempate' }).waitFor({ timeout: 20000 })
  const pedido = JSON.parse(fs.readFileSync(logClaude, 'utf8'))
  const prompt = pedido.entrada + pedido.arquivos.join(',')
  for (const t of ['Projeto A', 'PDF explica bem a horta.', 'Vídeo tem sensores funcionando.', 'Resumo de pB.', 'Rubrica teste', 'Clareza']) if (!pedido.entrada.includes(t)) falha(`pedido ao Claude sem "${t}"`)
  if (/youtu\.be|trabalho\.pdf/.test(prompt) || pedido.arquivos.length) falha('o desempate não deve enviar arquivos nem links dos projetos')
  passo('Claude recebe só os relatórios (justificativas e resumo) e a rubrica, sem arquivos')

  const nomes = async () => grupo.locator('[data-desempate-item]').evaluateAll((xs) => xs.map((x) => x.getAttribute('data-desempate-item')))
  if ((await nomes()).join() !== 'Projeto C,Projeto B,Projeto A') falha(`ordem sugerida inesperada: ${await nomes()}`)
  await grupo.getByText('66,6 → 66,5').waitFor()
  passo('ordem sugerida pelo Claude aparece com as novas notas')
  await foto('ranking-sugestao')

  await grupo.getByRole('button', { name: 'Subir Projeto A' }).click()
  if ((await nomes()).join() !== 'Projeto C,Projeto A,Projeto B') falha(`ordem depois de mover: ${await nomes()}`)
  await grupo.getByLabel('Critério desempate de Projeto A').fill('A horta do Projeto A tem justificativas mais completas que a do Projeto B.')
  await grupo.getByRole('button', { name: 'Aplicar desempate' }).click()
  await w.getByText('Desempate aplicado').waitFor()
  const d = dados()
  const av = (id) => d.avaliacoes.find((a) => a.id === id)
  if (av('aC').notaFinal !== 66.6 || av('aA').notaFinal !== 66.5 || av('aB').notaFinal !== 66.4) falha(`notas depois do desempate: ${['aC', 'aA', 'aB'].map((x) => av(x).notaFinal)}`)
  if (av('aA').desempate.posicao !== 2 || !av('aA').desempate.criterio.includes('mais completas')) falha('critério do Projeto A não salvo')
  if (av('aB').desempate.criterio !== 'Critério de teste 2 para Projeto B.') falha(`critério sugerido do Projeto B: ${av('aB').desempate.criterio}`)
  if (d.historico.filter((h) => h.acao === 'desempate').length !== 3) falha('histórico sem os 3 desempates')
  await w.locator('[data-grupo-empate]').first().waitFor({ state: 'detached' })
  passo('professor muda a ordem; notas viram 66,6 / 66,5 / 66,4 e o empate some do ranking')
  await foto('ranking-desempatado')

  await w.getByRole('link', { name: 'Projeto A' }).first().click()
  await w.getByRole('tab', { name: 'Avaliação' }).click()
  const rel = w.locator('[data-resumo]')
  await rel.getByText('Critério desempate: 2º de 3 projetos empatados com 66,6 (ajuste de -0,1, de 66,6 para 66,5). A horta do Projeto A', { exact: false }).waitFor()
  if (!av('aA').resumo.startsWith('Resumo de pA.\n\nCritério desempate: 2º de 3')) falha(`resumo do Projeto A: ${av('aA').resumo}`)
  passo('Resumo da avaliação ganha o parágrafo "Critério desempate"')

  await w.getByRole('link', { name: 'Avaliações' }).first().click()
  const arqCsv = path.join(tmp, 'avaliacoes.csv')
  await app.evaluate(({ session }, destino) => { session.defaultSession.once('will-download', (_e, item) => item.setSavePath(destino)) }, arqCsv)
  await w.getByRole('button', { name: /Exportar CSV/ }).click()
  for (let i = 0; i < 50 && !fs.existsSync(arqCsv); i++) await new Promise((r) => setTimeout(r, 100))
  await new Promise((r) => setTimeout(r, 300))
  const csv = fs.readFileSync(arqCsv, 'utf8')
  if (!csv.split('\n')[0].includes('Critério desempate') || !csv.includes('A horta do Projeto A tem justificativas')) falha('CSV sem o critério de desempate')
  passo('CSV traz a coluna "Critério desempate"')

  // Revisão que muda a nota da rubrica desfaz o desempate.
  await w.getByRole('link', { name: 'Revisar Projeto A' }).click()
  await w.getByRole('heading', { name: 'Projeto A' }).first().waitFor()
  await w.locator('body').click({ position: { x: 5, y: 5 } })
  await w.keyboard.press('4')
  await w.getByRole('button', { name: 'Conclusão' }).click()
  await w.getByText('ao salvar, o desempate é desfeito').waitFor()
  await w.keyboard.press('Control+s')
  for (let i = 0; i < 50 && dados().avaliacoes.find((a) => a.id === 'aA').desempate; i++) await new Promise((r) => setTimeout(r, 100))
  const aA = dados().avaliacoes.find((a) => a.id === 'aA')
  if (aA.resumo !== 'Resumo de pA.') falha(`critério de desempate deveria sair do resumo: ${aA.resumo}`)
  if (aA.desempate || aA.notaFinal !== 83.3) falha(`desempate deveria sair e a nota virar 83,3: ${JSON.stringify({ nota: aA.notaFinal, d: !!aA.desempate })}`)
  passo('mudar a nota na revisão desfaz o desempate e tira o critério do resumo')

  const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
  if (relevantes.length) falha(`erros no console: ${relevantes.join(' | ')}`)
  console.log(`\n${ok} passos ok`)
} finally {
  // A revisão aberta pode segurar o fechamento da janela: encerra o processo se demorar.
  const processo = app.process()
  await Promise.race([app.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))])
  if (processo.exitCode === null) processo.kill()
  try { fs.rmSync(tmp, { recursive: true, force: true }) } catch { /* Windows pode segurar arquivos por um instante */ }
}
process.exit(0)
