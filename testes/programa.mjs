/**
 * Teste de ponta a ponta do programa (Electron), sem rede e sem IA.
 * Uso: npm run build && xvfb-run -a node testes/programa.mjs   (no Windows: node testes/programa.mjs)
 */
import { _electron as electron } from 'playwright-core'
import { zipSync, strToU8, unzipSync } from 'fflate'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'notamilho-teste-'))
const perfil = path.join(tmp, 'perfil'), pasta = path.join(tmp, 'Dados Notamilho'), pasta2 = path.join(tmp, 'outra pasta')
const backup = path.join(tmp, 'backup.zip')
const SHOTS = process.env.SHOTS
fs.mkdirSync(pasta); fs.mkdirSync(pasta2)

// .sb3 mínimo: um ator com "quando a bandeira for clicada → diga Olá"
const pj = { targets: [
  { isStage: true, name: 'Stage', blocks: {}, variables: {}, lists: {}, costumes: [{ name: 'fundo' }], sounds: [] },
  { isStage: false, name: 'Gato', variables: { v1: ['pontos', 0] }, lists: {}, costumes: [{ name: 'gato-a' }], sounds: [{ name: 'Miau' }], blocks: {
    a: { opcode: 'event_whenflagclicked', next: 'b', topLevel: true, inputs: {}, fields: {} },
    b: { opcode: 'looks_sayforsecs', next: null, topLevel: false, inputs: { MESSAGE: [1, [10, 'Olá, horta!']], SECS: [1, [4, '2']] }, fields: {} },
  } },
] }
const sb3 = path.join(tmp, 'horta.sb3')
fs.writeFileSync(sb3, zipSync({ 'project.json': strToU8(JSON.stringify(pj)) }))

let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

async function abrir() {
  const app = await electron.launch({ args: ['.', '--no-sandbox', ...(process.env.CI || process.platform === 'linux' ? ['--disable-gpu'] : [])], env: { ...process.env, NOTAMILHO_PERFIL: perfil } })
  // Diálogos nativos não dá para clicar: o teste responde por eles.
  await app.evaluate(({ dialog }, [p, b]) => {
    globalThis.__pasta = p
    dialog.showOpenDialog = async (_j, o) => ({ canceled: false, filePaths: [(o ?? _j)?.properties?.includes('openFile') ? b : globalThis.__pasta] })
    dialog.showSaveDialog = async () => ({ canceled: false, filePath: b })
  }, [pasta, backup])
  const janela = await app.firstWindow()
  janela.on('pageerror', (e) => erros.push(e.message))
  janela.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
  await janela.setViewportSize({ width: 1280, height: 860 }).catch(() => {})
  return { app, janela }
}
const foto = async (j, nome) => SHOTS && j.screenshot({ path: path.join(SHOTS, `${nome}.png`) })

/* 1. Primeira abertura */
let { app, janela: w } = await abrir()
await w.getByRole('heading', { name: 'Boas-vindas ao Notamilho' }).waitFor()
await foto(w, '01-primeira-abertura')
await w.getByLabel('Seu nome (opcional)').fill('Lucas Teste')
await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
await w.getByRole('heading', { name: 'Olá, Lucas' }).waitFor()
if (!fs.existsSync(path.join(pasta, 'notamilho-dados.json'))) throw new Error('arquivo de dados não criado')
passo('primeira abertura: escolhe pasta, sem login, abre vazio')
await foto(w, '02-inicio-vazio')

/* 2. Rubrica do zero com um critério */
await w.getByRole('link', { name: 'Rubricas' }).first().click()
await w.getByRole('link', { name: 'Nova rubrica' }).click()
await w.getByText('Começar do zero').click()
await w.getByLabel('Nome da rubrica').fill('Scratch teste')
await w.getByRole('button', { name: 'Criar e abrir editor' }).click()
await w.getByRole('button', { name: 'Adicionar' }).click()
await w.getByLabel('Nome do critério').fill('Interatividade')
await w.getByRole('button', { name: 'Distribuir igualmente' }).click().catch(() => {})
await w.getByRole('button', { name: 'Salvar rubrica' }).click()
await w.getByText('Rubrica salva').first().waitFor()
passo('rubrica criada do zero e salva')

/* 3. Projeto Scratch com .sb3 */
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByRole('link', { name: 'Novo projeto' }).first().click()
await w.getByLabel('Nome do projeto').fill('Horta que conversa')
await w.getByLabel('Nome do estudante').fill('Ana Teste')
await w.getByRole('combobox', { name: /^Ano escolar/ }).selectOption({ index: 1 })
await w.locator('input[type=file]').setInputFiles(sb3)
await w.getByRole('combobox', { name: /^Rubrica/ }).selectOption({ index: 1 })
await w.getByRole('button', { name: /Cadastrar|Salvar/ }).last().click()
await w.getByRole('heading', { name: 'Horta que conversa' }).waitFor()
const sb3s = fs.readdirSync(path.join(pasta, 'arquivos-sb3'))
if (sb3s.length !== 1) throw new Error('sb3 não copiado: ' + sb3s)
passo('projeto cadastrado; .sb3 copiado para a pasta de dados')
await foto(w, '03-projeto')

/* 4. Avaliação manual */
await w.getByRole('button', { name: /Iniciar avaliação|Avaliar|Criar avaliação/ }).first().click()
await w.waitForURL(/revisar/)
await w.getByRole('button', { name: 'Avaliar com IA' }).click()
await w.getByText(/Cadastre sua chave da IA/).first().waitFor()
passo('IA sem chave: avisa para cadastrar em Configurações')
await w.getByRole('radio').first().check().catch(() => {})
await foto(w, '04-revisar')
await w.getByRole('button', { name: /^Salvar/ }).first().click()
await w.getByText(/salv/i).first().waitFor()
passo('avaliação salva')

/* 5. Configurações e backup */
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByText(pasta).waitFor()
await w.getByRole('button', { name: 'Salvar cópia de segurança' }).click()
await w.getByText(/Cópia salva em/).waitFor()
const conteudo = unzipSync(fs.readFileSync(backup))
if (!conteudo['notamilho-dados.json'] || !Object.keys(conteudo).some((k) => k.startsWith('arquivos-sb3/'))) throw new Error('backup incompleto')
passo('cópia de segurança .zip com dados e .sb3')
await foto(w, '05-configuracoes')
await app.close()

/* 6. Reabre: dados continuam */
;({ app, janela: w } = await abrir())
await w.getByRole('heading', { name: 'Olá, Lucas' }).waitFor()
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByText('Horta que conversa').first().waitFor()
passo('ao reabrir, os dados continuam lá')

/* 7. Troca para pasta vazia: copia os dados */
await app.evaluate((_e, p) => { globalThis.__pasta = p }, pasta2)
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByRole('button', { name: 'Trocar de pasta' }).click()
await w.getByText(/copiados para a nova pasta/).waitFor()
if (!fs.existsSync(path.join(pasta2, 'notamilho-dados.json')) || fs.readdirSync(path.join(pasta2, 'arquivos-sb3')).length !== 1) throw new Error('não copiou')
passo('trocar para pasta vazia copia dados e .sb3')

/* 8. Restaurar cópia */
await w.getByRole('button', { name: 'Restaurar uma cópia' }).click()
await w.getByRole('button', { name: 'Escolher arquivo e restaurar' }).click()
await w.getByText('Cópia de segurança restaurada.').waitFor()
if (!fs.readdirSync(pasta2).some((f) => f.startsWith('antes-de-restaurar-'))) throw new Error('sem cópia automática antes de restaurar')
passo('restaurar cópia guarda o estado anterior antes')
await app.close()

const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
