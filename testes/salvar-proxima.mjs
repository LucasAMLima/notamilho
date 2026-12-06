/**
 * Teste de ponta a ponta de "Salvar e próxima" (Electron), sem rede e sem IA.
 * Confere que o botão não volta para projetos já revisados e que acha também os projetos ainda sem avaliação.
 * Uso: npm run build && xvfb-run -a node testes/salvar-proxima.mjs   (no Windows: node testes/salvar-proxima.mjs)
 */
import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-proxima-'))
const perfil = path.join(tmp, 'perfil'), dadosDir = path.join(tmp, 'Dados Ideathon')
fs.mkdirSync(dadosDir)
const falha = (m) => { throw new Error(m) }
let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

// Dados prontos: uma rubrica de um critério para PDF e para vídeo, e projetos em cada situação.
const nivel = (n) => ({ id: `n${n}`, nivel: n, pontos: n * 10, descricao: `Nível ${n}`, regra: '', itens: [] })
const rubrica = { id: 'r1', nome: 'Rubrica teste', descricao: '', versao: '1', ativa: true, criterios: [
  { id: 'c1', nome: 'Clareza', foco: '', peso: 1, ordem: 1, desempate: false, permiteZerar: false, condicaoZerar: '', niveis: [0, 1, 2, 3].map(nivel) },
] }
const anexo = { nome: 'trabalho.pdf', ext: 'pdf', tamanho: 10, em: '2026-01-01T00:00:00.000Z' }
const video = { tipo: 'link', endereco: 'https://youtu.be/teste', nome: '', em: '2026-01-01T00:00:00.000Z' }
const t = (i) => `2026-01-0${i}T00:00:00.000Z`
const projeto = (id, nome, i, status, comVideo = true) => ({ id, nomeProjeto: nome, nomeEstudante: '', nre: '', anoEscolar: null, pdf: anexo, ppt: null, video: comVideo ? video : null, status, criadoPor: '', criadoEm: t(i) })
const notas = (nivelId) => ({ pdf: { rubricaId: 'r1', notas: [{ criterioId: 'c1', nivelId, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }] }, video: { rubricaId: 'r1', notas: [{ criterioId: 'c1', nivelId, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' }] } })
const avaliacao = (id, projetoId, i, status, nivelId = null) => ({ id, projetoId, status, notaFinal: null, resumo: '', revisadoHumanamente: status === 'revisado', partes: notas(nivelId), distribuicao: null, criadoPor: '', revisadoPor: null, criadoEm: t(i), atualizadoEm: t(i) })
const inicial = {
  versao: 1, avaliador: 'Teste',
  rubricas: [rubrica],
  configuracao: { cenarios: {}, rubricas: { pdf: 'r1', ppt: 'r1', video: 'r1' } },
  projetos: [
    projeto('pA', 'Projeto A', 1, 'aguardando_revisao'), // a pessoa já revisou e salvou como "Aguardando revisão"
    projeto('pB', 'Projeto B', 2, 'em_avaliacao'), // começamos aqui
    projeto('pC', 'Projeto C', 3, 'revisado'),
    projeto('pD', 'Projeto D', 4, 'aguardando_revisao'), // só a IA corrigiu
    projeto('pE', 'Projeto E', 5, 'pendente'), // cadastrado, ainda sem avaliação
    projeto('pF', 'Projeto F', 6, 'pendente', false), // só PDF: não dá para corrigir
  ],
  avaliacoes: [
    avaliacao('aA', 'pA', 1, 'aguardando_revisao', 'n2'),
    avaliacao('aB', 'pB', 2, 'em_avaliacao'),
    avaliacao('aC', 'pC', 3, 'revisado', 'n3'),
    avaliacao('aD', 'pD', 4, 'aguardando_revisao', 'n1'),
  ],
  historico: [{ id: 'h1', avaliacaoId: 'aA', usuarioId: 'Teste', acao: 'revisao_manual', modelo: null, nota: 40, observacao: '', em: t(1) }],
}
fs.writeFileSync(path.join(dadosDir, 'ideathon-dados.json'), JSON.stringify(inicial))

const app = await electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu'], env: { ...process.env, IDEATHON_PERFIL: perfil } })
await app.evaluate(({ dialog }, dados) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dados] }) }, dadosDir)
const w = await app.firstWindow()
w.on('pageerror', (e) => erros.push(e.message))
w.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
await w.setViewportSize({ width: 1280, height: 860 }).catch(() => {})
const dados = () => JSON.parse(fs.readFileSync(path.join(dadosDir, 'ideathon-dados.json'), 'utf8'))

await w.getByRole('heading', { name: 'Boas-vindas ao Ideathon' }).waitFor()
await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByRole('link', { name: 'Projeto B' }).first().click()
await w.getByRole('link', { name: 'Corrigir' }).first().click()

/** Preenche os dois critérios (PDF e vídeo) e aperta "Salvar e próxima"; devolve o nome do projeto que abriu. */
async function corrigirESeguir(nome) {
  await w.getByRole('heading', { name: nome }).first().waitFor()
  await w.locator('body').click({ position: { x: 5, y: 5 } })
  await w.keyboard.press('3'); await w.keyboard.press('n'); await w.keyboard.press('3')
  await w.getByRole('button', { name: 'Salvar e próxima' }).click()
}

await corrigirESeguir('Projeto B')
await w.getByRole('heading', { name: 'Projeto D' }).first().waitFor({ timeout: 10000 })
passo('depois de B vai para D: pula C (revisado) e não volta para A (já revisado, salvo como "Aguardando revisão")')

await corrigirESeguir('Projeto D')
await w.getByRole('heading', { name: 'Projeto E' }).first().waitFor({ timeout: 10000 })
const avE = dados().avaliacoes.find((a) => a.projetoId === 'pE')
if (!avE || avE.status !== 'em_avaliacao') falha('avaliação de E não foi criada: ' + JSON.stringify(avE))
passo('depois de D vai para E, que ainda não tinha avaliação (a avaliação é criada na hora)')

await corrigirESeguir('Projeto E')
await w.getByText('Não há mais avaliações para corrigir.').waitFor({ timeout: 10000 })
if (dados().avaliacoes.some((a) => a.projetoId === 'pF')) falha('F (só PDF) não deveria ganhar avaliação')
passo('sem mais pendentes: avisa e não mexe no projeto que só tem PDF')

await app.close()
const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
