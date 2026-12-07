/**
 * Teste de ponta a ponta de "Gerar relatórios" em Avaliações (Electron), sem rede e sem IA.
 * Confere que o PDF é gerado com nome do projeto, pontuação e resumo de cada avaliação do filtro.
 * Uso: npm run build && xvfb-run -a node testes/relatorio-pdf.mjs   (no Windows: node testes/relatorio-pdf.mjs)
 * Com RELATORIO_SAIDA=<arquivo.pdf> o PDF gerado é copiado para lá (para olhar).
 */
import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-relatorio-'))
const perfil = path.join(tmp, 'perfil'), dadosDir = path.join(tmp, 'Dados Ideathon'), destino = path.join(tmp, 'saida', 'relatorio.pdf')
fs.mkdirSync(dadosDir); fs.mkdirSync(path.dirname(destino))
const falha = (m) => { throw new Error(m) }
let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

const nivel = (n) => ({ id: `n${n}`, nivel: n, pontos: n * 30, descricao: `Nível ${n}`, regra: '', itens: [] })
const rubrica = { id: 'r1', nome: 'Rubrica teste', descricao: '', versao: '1', ativa: true, criterios: [
  { id: 'c1', nome: 'Clareza', foco: '', peso: 1, ordem: 1, desempate: false, permiteZerar: false, condicaoZerar: '', niveis: [0, 1, 2, 3].map(nivel) },
] }
const anexo = { nome: 'trabalho.pdf', ext: 'pdf', tamanho: 10, em: '2026-01-01T00:00:00.000Z' }
const video = { tipo: 'link', endereco: 'https://youtu.be/teste', nome: '', em: '2026-01-01T00:00:00.000Z' }
const t = (i) => `2026-01-0${i}T00:00:00.000Z`
const projeto = (id, nome, estudante, ano, i, status) => ({ id, nomeProjeto: nome, nomeEstudante: estudante, nre: 'Cascavel', anoEscolar: ano, pdf: anexo, ppt: null, video, status, criadoPor: '', criadoEm: t(i) })
const notas = (pdf, vid) => ({
  pdf: { rubricaId: 'r1', notas: [{ criterioId: 'c1', nivelId: pdf, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }] },
  video: { rubricaId: 'r1', notas: [{ criterioId: 'c1', nivelId: vid, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }] },
})
const avaliacao = (id, projetoId, i, status, nota, resumo, pdf, vid) => ({
  id, projetoId, status, notaFinal: nota, resumo, revisadoHumanamente: status === 'revisado', partes: notas(pdf, vid),
  distribuicao: nota === null ? null : { pdf: 60, video: 40 }, criadoPor: 'Ana', revisadoPor: status === 'revisado' ? 'Ana' : null, criadoEm: t(i), atualizadoEm: t(i),
})
const inicial = {
  versao: 1, avaliador: 'Ana',
  rubricas: [rubrica],
  configuracao: { cenarios: { 'pdf+video': { pontos: { pdf: 60, video: 40 } } }, rubricas: { pdf: 'r1', ppt: 'r1', video: 'r1' } },
  projetos: [
    projeto('pA', 'Horta vertical com garrafas PET', 'Maria Souza', 7, 1, 'revisado'),
    projeto('pB', 'Água da chuva na escola', 'João Lima', 9, 2, 'aguardando_revisao'),
    projeto('pC', 'Compostagem <b>na</b> cantina', 'Pedro & Ana', 10, 3, 'em_avaliacao'),
  ],
  avaliacoes: [
    avaliacao('aA', 'pA', 1, 'revisado', 86.7, 'O trabalho escrito apresenta o problema com clareza e dados da própria escola.\n\nO vídeo mostra a horta funcionando e explica as etapas de montagem.', 'n3', 'n2'),
    avaliacao('aB', 'pB', 2, 'aguardando_revisao', 60, 'Boa ideia, mas faltam medições do volume de água captado.', 'n2', 'n2'),
    avaliacao('aC', 'pC', 3, 'em_avaliacao', null, '', null, null),
  ],
  historico: [],
}
fs.writeFileSync(path.join(dadosDir, 'ideathon-dados.json'), JSON.stringify(inicial))

const app = await electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu'], env: { ...process.env, IDEATHON_PERFIL: perfil } })
await app.evaluate(({ dialog, shell }, { dados, destino }) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dados] })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: destino })
  shell.openPath = async () => ''
}, { dados: dadosDir, destino })
const w = await app.firstWindow()
w.on('pageerror', (e) => erros.push(e.message))
w.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
await w.setViewportSize({ width: 1280, height: 860 }).catch(() => {})

await w.getByRole('heading', { name: 'Boas-vindas ao Ideathon' }).waitFor()
await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
await w.getByRole('link', { name: 'Avaliações' }).first().click()
await w.getByRole('heading', { name: 'Avaliações', exact: true }).waitFor()
await w.getByRole('button', { name: 'Gerar relatórios' }).click()
await w.getByText('Relatório salvo com 3 avaliações.').waitFor({ timeout: 20000 })
const pdf = fs.readFileSync(destino)
if (pdf.subarray(0, 5).toString() !== '%PDF-') falha('o arquivo salvo não é um PDF')
if (pdf.length < 5000) falha(`PDF pequeno demais (${pdf.length} bytes)`)
passo(`botão gera o PDF e salva onde a pessoa escolheu (${Math.round(pdf.length / 1024)} KB)`)

// O texto do PDF: nome, nota e resumo de cada avaliação (e o "<b>" do nome aparece como texto, não como marcação).
const { execFileSync } = await import('node:child_process')
let texto = ''
try { texto = execFileSync('pdftotext', ['-layout', destino, '-'], { encoding: 'utf8' }) } catch { console.log('(pdftotext não encontrado: pulei a conferência do texto)') }
if (texto) {
  for (const esperado of ['Relatório de avaliações', 'Horta vertical com garrafas PET', '86,7', 'Água da chuva na escola', 'faltam medições', 'Compostagem <b>na</b> cantina', 'Nenhum resumo registrado', 'Resumo da avaliação']) {
    if (!texto.toLowerCase().includes(esperado.toLowerCase())) falha(`o PDF não tem "${esperado}"`)
  }
  passo('PDF traz nome do projeto, pontuação e resumo de cada avaliação, com o texto dos dados escapado')
}

// Com filtro: só as avaliações filtradas entram.
await w.getByLabel('Status').selectOption('revisado')
await w.getByText('1 encontradas').waitFor()
await w.getByRole('button', { name: 'Gerar relatórios' }).click()
await w.getByText('Relatório salvo com 1 avaliação.').waitFor({ timeout: 20000 })
if (texto) {
  const t2 = execFileSync('pdftotext', ['-layout', destino, '-'], { encoding: 'utf8' })
  if (!t2.includes('Horta vertical') || t2.includes('Água da chuva')) falha('o relatório filtrado tem avaliações de fora do filtro')
  if (!t2.includes('Filtro: Revisado')) falha('o relatório filtrado não diz qual filtro foi usado')
}
passo('relatório respeita o filtro da tela')

if (process.env.RELATORIO_SAIDA) {
  await w.getByLabel('Status').selectOption('')
  fs.rmSync(destino)
  await w.getByRole('button', { name: 'Gerar relatórios' }).click()
  for (let i = 0; i < 100 && !fs.existsSync(destino); i++) await new Promise((r) => setTimeout(r, 200))
  fs.copyFileSync(destino, process.env.RELATORIO_SAIDA)
}

await app.close()
const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
