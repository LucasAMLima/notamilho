/**
 * Teste de ponta a ponta de "Adicionar pasta de projetos" (Electron), sem rede.
 * Uso: npm run build && xvfb-run -a node testes/pasta-projetos.mjs   (no Windows: node testes/pasta-projetos.mjs)
 */
import { _electron as electron } from 'playwright-core'
import { zipSync, strToU8 } from 'fflate'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-pasta-'))
const perfil = path.join(tmp, 'perfil'), dadosDir = path.join(tmp, 'Dados Ideathon'), lote = path.join(tmp, 'Projetos 2026')
const SHOTS = process.env.SHOTS
fs.mkdirSync(dadosDir)

const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'
const PPTX = zipSync({ 'ppt/slides/slide1.xml': strToU8('<p:sld><a:t>Slide</a:t></p:sld>') })
const VIDEO = 'video de teste'
/** Uma subpasta por projeto, com os arquivos indicados. */
const estrutura = {
  'Horta inteligente': { 'trabalho.pdf': PDF, 'video final.mp4': VIDEO, 'Thumbs.db': 'x', '~$trabalho.docx': 'x', 'leia-me.txt': 'x' },
  'Água limpa': { 'apresentacao.pptx': PPTX, 'video.mov': VIDEO },
  'Só vídeo': { 'video.mp4': VIDEO },
  'Só PDF': { 'trabalho.pdf': PDF },
  'Só PPT': { 'slides.pptx': PPTX },
  'PDF e PPT': { 'a.pdf': PDF, 'b.pptx': PPTX, 'c.mp4': VIDEO },
  'Dois vídeos': { 'a.pdf': PDF, 'v1.mp4': VIDEO, 'v2.mp4': VIDEO },
  'PPT antigo': { 'slides.ppt': 'antigo', 'v.mp4': VIDEO },
  'Vazia': {},
}
for (const [pasta, arquivos] of Object.entries(estrutura)) {
  fs.mkdirSync(path.join(lote, pasta), { recursive: true })
  for (const [nome, conteudo] of Object.entries(arquivos)) fs.writeFileSync(path.join(lote, pasta, nome), conteudo)
}

let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []
const falha = (m) => { throw new Error(m) }

const app = await electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu'], env: { ...process.env, IDEATHON_PERFIL: perfil } })
// Diálogos nativos não dá para clicar: o teste responde por eles, pelo título.
await app.evaluate(({ dialog }, [dados, pastaLote]) => {
  globalThis.__lote = pastaLote
  dialog.showOpenDialog = async (_j, o) => ({ canceled: false, filePaths: [/projetos/i.test((o ?? _j)?.title ?? '') ? globalThis.__lote : dados] })
}, [dadosDir, lote])
const w = await app.firstWindow()
w.on('pageerror', (e) => erros.push(e.message))
w.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
await w.setViewportSize({ width: 1280, height: 860 }).catch(() => {})
const foto = async (nome) => SHOTS && w.screenshot({ path: path.join(SHOTS, `${nome}.png`) })
const dados = () => JSON.parse(fs.readFileSync(path.join(dadosDir, 'ideathon-dados.json'), 'utf8'))

await w.getByRole('heading', { name: 'Boas-vindas ao Ideathon' }).waitFor()
await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
await w.getByRole('link', { name: 'Projetos' }).first().click()

/* 1. Botão ao lado de "Novo projeto" e prévia do que vai acontecer */
const novo = w.getByRole('link', { name: 'Novo projeto' }).first()
const botao = w.getByRole('button', { name: 'Adicionar pasta de projetos' })
const [a, b] = [await novo.boundingBox(), await botao.boundingBox()]
if (!a || !b || Math.abs(a.y - b.y) > 4 || b.x < a.x) falha('botão não está ao lado de Novo projeto')
passo('botão "Adicionar pasta de projetos" ao lado de "Novo projeto"')
await botao.click()
const dlg = w.getByRole('dialog', { name: 'Adicionar pasta de projetos' })
await dlg.waitFor()
const acao = async (nome) => dlg.locator('li', { hasText: nome }).first().getAttribute('data-acao')
const esperado = {
  'Horta inteligente': 'cadastrar', 'Água limpa': 'cadastrar',
  'Só vídeo': 'rejeitar', 'Só PDF': 'rejeitar', 'Só PPT': 'rejeitar',
  'PDF e PPT': 'ignorar', 'Dois vídeos': 'ignorar', 'PPT antigo': 'ignorar', 'Vazia': 'ignorar',
}
for (const [nome, a] of Object.entries(esperado)) if ((await acao(nome)) !== a) falha(`${nome}: esperava ${a}, veio ${await acao(nome)}`)
await dlg.getByText('Tem mais de um arquivo do mesmo tipo (vídeos)').waitFor()
await dlg.getByText(/\.ppt antigo/).waitFor()
await foto('pasta-01-previa')
passo('prévia: PDF ou PPT + vídeo cadastra; um arquivo só rejeita; PDF e PPT, repetidos, .ppt antigo e pasta vazia ficam de fora com o motivo')

/* 2. Cadastro em lote */
await dlg.getByRole('button', { name: 'Cadastrar 5 projetos' }).click()
await dlg.waitFor({ state: 'hidden' })
await w.getByText('2 projetos cadastrados, 3 rejeitados automaticamente.').waitFor()
const d = dados()
if (d.projetos.length !== 5) falha('esperava 5 projetos, veio ' + d.projetos.length)
const por = (n) => d.projetos.find((p) => p.nomeProjeto === n) ?? falha('faltou ' + n)
const horta = por('Horta inteligente'), agua = por('Água limpa')
if (horta.status !== 'pendente' || agua.status !== 'pendente') falha('projetos válidos deveriam ficar pendentes')
if (horta.nomeEstudante !== '' || !horta.pdf || horta.ppt || horta.video?.endereco !== path.join(lote, 'Horta inteligente', 'video final.mp4')) falha('Horta: ' + JSON.stringify(horta))
if (!fs.existsSync(path.join(dadosDir, 'anexos', horta.id, 'pdf.pdf'))) falha('PDF não copiado')
if (!agua.ppt || agua.pdf || !fs.existsSync(path.join(dadosDir, 'anexos', agua.id, 'ppt.pptx'))) falha('PPT não copiado')
for (const n of ['Só vídeo', 'Só PDF', 'Só PPT']) {
  const p = por(n)
  const av = d.avaliacoes.find((x) => x.projetoId === p.id)
  if (p.status !== 'rejeitado' || av?.status !== 'rejeitado' || !av.rejeitadoAutomatico) falha(`${n} não foi rejeitado automaticamente`)
  if (!d.historico.some((h) => h.avaliacaoId === av.id && h.acao === 'rejeitada' && /Projeto rejeitado: veio só/.test(h.observacao))) falha(`${n} sem histórico de rejeição`)
}
await w.getByRole('link', { name: 'Horta inteligente' }).first().waitFor()
await foto('pasta-02-lista')
passo('5 projetos cadastrados só com o nome da pasta: 2 pendentes (PDF + vídeo e PPT + vídeo) e 3 rejeitados automaticamente, com histórico')

/* 3. A mesma pasta de novo não duplica */
await botao.click()
await dlg.waitFor()
if ((await acao('Horta inteligente')) !== 'ignorar') falha('projeto repetido não foi ignorado')
await dlg.getByText('Já existe um projeto com esse nome.').first().waitFor()
if (!(await dlg.getByRole('button', { name: 'Nada para cadastrar' }).isDisabled())) falha('botão deveria estar desativado')
await dlg.getByRole('button', { name: 'Cancelar' }).click()
passo('adicionar a mesma pasta de novo não duplica projetos')

/* 4. Pasta sem subpastas: orienta a escolher a pasta de cima */
await app.evaluate((_e, p) => { globalThis.__lote = p }, path.join(lote, 'Horta inteligente'))
await botao.click()
await dlg.getByText(/Parece a pasta de um projeto só/).waitFor()
await dlg.getByRole('button', { name: 'Cancelar' }).click()
passo('pasta de um projeto só (sem subpastas): orienta a escolher a pasta de cima')

await app.close()
const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
