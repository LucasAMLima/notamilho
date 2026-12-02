/**
 * Teste de ponta a ponta do programa (Electron), sem rede e sem IA: PDF, PPT e vídeo, pontos por parte, cópia de segurança.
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

// Arquivos de exemplo: um PDF mínimo e um .pptx com dois slides
const pdf = path.join(tmp, 'trabalho escrito.pdf')
fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
const slide = (t) => strToU8(`<p:sld><p:txBody><a:p><a:r><a:t>${t}</a:t></a:r></a:p></p:txBody></p:sld>`)
const pptx = path.join(tmp, 'apresentacao.pptx')
fs.writeFileSync(pptx, zipSync({ 'ppt/slides/slide1.xml': slide('Horta que conversa'), 'ppt/slides/slide2.xml': slide('Sensores de umidade') }))
const pptVelho = path.join(tmp, 'antigo.ppt')
fs.writeFileSync(pptVelho, 'nao e pptx')

const claudeFalso = path.resolve('testes/claude-falso.cjs')
const logClaude = path.join(tmp, 'claude-pedido.json')

let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }
const erros = []

async function abrir() {
  const app = await electron.launch({ args: ['.', '--no-sandbox', ...(process.env.CI || process.platform === 'linux' ? ['--disable-gpu'] : [])], env: { ...process.env, NOTAMILHO_PERFIL: perfil, NOTAMILHO_CLAUDE_JS: claudeFalso, NOTAMILHO_CLAUDE_LOG: logClaude } })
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
await w.getByLabel('Nome da rubrica').fill('Rubrica teste')
await w.getByRole('button', { name: 'Criar e abrir editor' }).click()
await w.getByRole('button', { name: 'Adicionar' }).click()
await w.getByLabel('Nome do critério').fill('Clareza')
await w.getByRole('button', { name: 'Distribuir igualmente' }).click().catch(() => {})
await w.getByRole('button', { name: 'Salvar rubrica' }).click()
await w.getByText('Rubrica salva').first().waitFor()
passo('rubrica criada do zero e salva')

/* 3. Configurações: rubrica de cada parte e um cenário personalizado */
const dados = () => JSON.parse(fs.readFileSync(path.join(pasta, 'notamilho-dados.json'), 'utf8'))
await w.getByRole('link', { name: 'Configurações' }).first().click()
for (const parte of ['do PDF', 'da Apresentação \\(PPT\\)', 'do Vídeo']) await w.getByRole('combobox', { name: new RegExp(`^Rubrica ${parte}`) }).selectOption({ index: 1 })
const linhaPdfPpt = w.locator('tr[data-cenario="pdf+ppt"]')
await linhaPdfPpt.getByRole('checkbox').check()
await linhaPdfPpt.getByRole('textbox', { name: /^PDF/ }).fill('50')
await linhaPdfPpt.getByRole('textbox', { name: /^PPT/ }).fill('40')
await foto(w, '03-configuracoes-pontos')
await w.getByRole('button', { name: 'Salvar distribuição' }).click()
await w.getByText('Distribuição de pontos salva.').waitFor()
const cfg = dados().configuracao
if (cfg.pesos.pdf !== 30 || cfg.pesos.ppt !== 30 || cfg.pesos.video !== 40) throw new Error('pesos padrão errados: ' + JSON.stringify(cfg.pesos))
if (cfg.cenarios['pdf+ppt']?.pontos.pdf !== 50 || cfg.cenarios['pdf+ppt']?.pontos.ppt !== 40) throw new Error('cenário não salvo: ' + JSON.stringify(cfg.cenarios))
if (!cfg.rubricas.pdf || !cfg.rubricas.ppt || !cfg.rubricas.video) throw new Error('rubricas por parte não salvas')
passo('configurações: rubrica por parte, pesos 30/30/40 e cenário PDF+PPT personalizado (50/40)')
await w.getByTestId('situacao-claude-code').getByText('Instalado (versão 9.9.9)').waitFor()
await w.getByTestId('situacao-claude-code').getByText('Conectado à sua conta Claude').waitFor()
await w.getByRole('radio', { name: /Chave de API/ }).click()
await w.getByText('sem chave').waitFor()
await w.getByRole('radio', { name: /Plano Claude/ }).click()
await w.getByTestId('situacao-claude-code').waitFor()
passo('IA: plano Claude (Claude Code) é o padrão, detectado e conectado; dá para trocar para chave de API')

/* 4. Projeto com PDF, PPT e vídeo por link */
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByRole('link', { name: 'Novo projeto' }).first().click()
await w.getByLabel('Nome do projeto').fill('Horta que conversa')
await w.getByLabel('Nome do estudante').fill('Ana Teste')
await w.getByRole('combobox', { name: /^Ano escolar/ }).selectOption('8')
await w.getByLabel('PDF (trabalho escrito)').setInputFiles(pdf)
await w.getByLabel('Apresentação (PPT)').setInputFiles(pptVelho)
await w.getByRole('radio', { name: /^Link/ }).check()
await w.getByLabel('Link do vídeo').fill('https://youtu.be/exemplo123')
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByText(/Arquivos .ppt antigos não são aceitos/).first().waitFor()
passo('apresentação .ppt antiga é recusada com orientação')
await w.getByLabel('Apresentação (PPT)').setInputFiles(pptx)
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByRole('heading', { name: 'Horta que conversa' }).waitFor()
const proj = dados().projetos[0]
if (!fs.existsSync(path.join(pasta, 'anexos', proj.id, 'pdf.pdf')) || !fs.existsSync(path.join(pasta, 'anexos', proj.id, 'ppt.pptx'))) throw new Error('anexos não copiados')
if (proj.video?.tipo !== 'link' || proj.video.endereco !== 'https://youtu.be/exemplo123') throw new Error('vídeo não salvo como link: ' + JSON.stringify(proj.video))
await w.getByText(/PDF 30 · PPT 30 · Vídeo 40/).waitFor()
passo('projeto cadastrado; PDF e PPT copiados para a pasta, vídeo guardado como link; vale 30/30/40')
await foto(w, '04-projeto')

/* 5. Correção por parte */
await w.getByRole('button', { name: 'Criar avaliação' }).first().click()
await w.waitForURL(/revisar/)
await w.getByRole('button', { name: 'Avaliar PDF com IA' }).click()
await w.getByRole('log', { name: 'Andamento da correção' }).getByText('Nota entregue.').waitFor()
await w.getByText(/Sugestão da IA aplicada no PDF/).first().waitFor()
const pedido = JSON.parse(fs.readFileSync(logClaude, 'utf8'))
if (!pedido.arquivos.includes('documento-1.pdf') || !pedido.args.includes('--json-schema') || !pedido.args.join(' ').includes('--tools Read')) throw new Error('pedido ao Claude Code inesperado: ' + JSON.stringify(pedido.args) + pedido.arquivos)
if (/Ana Teste/.test(pedido.entrada)) throw new Error('nome do estudante foi no pedido')
await foto(w, '05-console-claude-code')
passo('Avaliar com IA pelo Claude Code: lê o PDF numa pasta temporária, mostra o andamento e aplica a nota')
// Nível máximo em todos os critérios das três partes, pelo teclado
await w.getByRole('heading', { name: 'Horta que conversa' }).click()
for (let k = 0; k < 30 && !(await w.getByRole('heading', { name: 'Conclusão' }).isVisible()); k++) {
  await w.keyboard.press('4'); await w.keyboard.press('n')
}
await w.getByRole('heading', { name: 'Conclusão' }).waitFor()
await foto(w, '05-revisar-conclusao')
await w.getByRole('radio', { name: /^Revisado/ }).check()
await w.getByRole('button', { name: 'Salvar', exact: true }).click()
await w.getByText(/Avaliação salva. Nota final/).first().waitFor()
const av = dados().avaliacoes[0]
if (JSON.stringify(av.distribuicao) !== JSON.stringify({ pdf: 30, ppt: 30, video: 40 })) throw new Error('distribuição errada: ' + JSON.stringify(av.distribuicao))
if (!av.partes.pdf || !av.partes.ppt || !av.partes.video) throw new Error('faltou parte na avaliação')
if (!(av.notaFinal > 0 && av.notaFinal <= 100)) throw new Error('nota final inválida: ' + av.notaFinal)
passo(`avaliação por parte salva (nota final ${av.notaFinal})`)

/* 6. Sem vídeo: usa o cenário personalizado */
await w.goto(`app://notamilho/projetos/${proj.id}/editar`).catch(() => {})
await w.getByRole('heading', { name: 'Editar projeto' }).waitFor()
await w.getByLabel('Link do vídeo').fill('')
await w.getByRole('button', { name: 'Salvar alterações' }).click()
await w.getByRole('tab', { name: 'Visão geral' }).click()
await w.getByText(/PDF 50 · PPT 40/).waitFor()
if (dados().projetos[0].video !== null) throw new Error('vídeo não removido')
const av2 = dados().avaliacoes[0]
if (av2.notaFinal !== 90 || JSON.stringify(av2.distribuicao) !== JSON.stringify({ pdf: 50, ppt: 40 })) throw new Error('nota não recalculada: ' + av2.notaFinal + ' ' + JSON.stringify(av2.distribuicao))
passo('sem o vídeo, o projeto passa a valer PDF 50 + PPT 40 (cenário personalizado) e a nota vira 90')

/* 7. Backup */
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByText(pasta).waitFor()
await w.getByRole('button', { name: 'Salvar cópia de segurança' }).click()
await w.getByText(/Cópia salva em/).waitFor()
const conteudo = unzipSync(fs.readFileSync(backup))
if (!conteudo['notamilho-dados.json'] || !conteudo[`anexos/${proj.id}/pdf.pdf`] || !conteudo[`anexos/${proj.id}/ppt.pptx`]) throw new Error('backup incompleto: ' + Object.keys(conteudo))
passo('cópia de segurança .zip com dados, PDF e apresentação')
await app.close()

/* 8. Reabre: dados continuam */
;({ app, janela: w } = await abrir())
await w.getByRole('heading', { name: 'Olá, Lucas' }).waitFor()
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByText('Horta que conversa').first().waitFor()
await w.getByText('PDF + PPT').first().waitFor()
passo('ao reabrir, os dados continuam lá')

/* 9. Troca para pasta vazia: copia os dados */
await app.evaluate((_e, p) => { globalThis.__pasta = p }, pasta2)
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByRole('button', { name: 'Trocar de pasta' }).click()
await w.getByText(/copiados para a nova pasta/).waitFor()
if (!fs.existsSync(path.join(pasta2, 'notamilho-dados.json')) || !fs.existsSync(path.join(pasta2, 'anexos', proj.id, 'ppt.pptx'))) throw new Error('não copiou')
passo('trocar para pasta vazia copia dados e anexos')

/* 10. Restaurar cópia */
fs.rmSync(path.join(pasta2, 'anexos', proj.id, 'pdf.pdf'))
fs.writeFileSync(path.join(pasta2, 'anexos', proj.id, 'ppt.pdf'), '%PDF sobra')
await w.getByRole('button', { name: 'Restaurar uma cópia' }).click()
await w.getByRole('button', { name: 'Escolher arquivo e restaurar' }).click()
await w.getByText('Cópia de segurança restaurada.').waitFor()
if (!fs.readdirSync(pasta2).some((f) => f.startsWith('antes-de-restaurar-'))) throw new Error('sem cópia automática antes de restaurar')
const restaurados = fs.readdirSync(path.join(pasta2, 'anexos', proj.id)).sort().join(',')
if (restaurados !== 'pdf.pdf,ppt.pptx') throw new Error('anexos restaurados errados: ' + restaurados)
passo('restaurar cópia guarda o estado anterior e repõe os anexos exatamente')
await app.close()

/* 11. Texto dos slides para a IA */
const { createRequire } = await import('node:module')
const ia = createRequire(import.meta.url)('../electron/ia.cjs')
const texto = ia.textoDaApresentacao('pptx', fs.readFileSync(pptx))
if (!/Slide 1\nHorta que conversa/.test(texto) || !/Slide 2\nSensores de umidade/.test(texto)) throw new Error('texto dos slides: ' + texto)
passo('texto dos slides (.pptx) extraído em ordem para a IA')

const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
