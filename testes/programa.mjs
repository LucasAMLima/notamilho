/**
 * Teste de ponta a ponta do programa (Electron), sem rede e sem IA: PDF ou PPT + vídeo, combinações rejeitadas, pontos por parte, cópia de segurança.
 * Uso: npm run build && xvfb-run -a node testes/programa.mjs   (no Windows: node testes/programa.mjs)
 */
import { _electron as electron } from 'playwright-core'
import { zipSync, strToU8, unzipSync } from 'fflate'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-teste-'))
const perfil = path.join(tmp, 'perfil'), pasta = path.join(tmp, 'Dados Ideathon'), pasta2 = path.join(tmp, 'outra pasta')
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
  const app = await electron.launch({ args: ['.', '--no-sandbox', ...(process.env.CI || process.platform === 'linux' ? ['--disable-gpu'] : [])], env: { ...process.env, IDEATHON_PERFIL: perfil, IDEATHON_CLAUDE_JS: claudeFalso, IDEATHON_CLAUDE_LOG: logClaude } })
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
await w.getByRole('heading', { name: 'Boas-vindas ao Ideathon' }).waitFor()
await foto(w, '01-primeira-abertura')
await w.getByLabel('Seu nome (opcional)').fill('Lucas Teste')
await w.getByRole('button', { name: 'Escolher pasta de dados' }).click()
await w.getByRole('heading', { name: 'Olá, Lucas' }).waitFor()
if (!fs.existsSync(path.join(pasta, 'ideathon-dados.json'))) throw new Error('arquivo de dados não criado')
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

/* 3. Configurações: rubrica de cada parte e pontos das combinações */
const dados = () => JSON.parse(fs.readFileSync(path.join(pasta, 'ideathon-dados.json'), 'utf8'))
await w.getByRole('link', { name: 'Configurações' }).first().click()
for (const parte of ['do PDF', 'da Apresentação \\(PPT\\)', 'do Vídeo']) await w.getByRole('combobox', { name: new RegExp(`^Rubrica ${parte}`) }).selectOption({ index: 1 })
for (const k of ['pdf', 'ppt', 'video']) await w.locator(`tr[data-cenario="${k}"]`).getByText('Rejeitado').waitFor()
const linhaPdfVideo = w.locator('tr[data-cenario="pdf+video"]')
await linhaPdfVideo.getByRole('textbox', { name: /^PDF/ }).fill('70')
await w.getByText('PDF + Vídeo soma 120 e precisa somar 100.').waitFor()
await linhaPdfVideo.getByRole('textbox', { name: /^PDF/ }).fill('60')
await linhaPdfVideo.getByRole('textbox', { name: /^Vídeo/ }).fill('40')
await foto(w, '03-configuracoes-pontos')
await w.getByRole('button', { name: 'Salvar distribuição' }).click()
await w.getByText('Distribuição de pontos salva.').waitFor()
const cfg = dados().configuracao
if (cfg.pesos !== undefined) throw new Error('pesos antigos continuam na configuração')
if (JSON.stringify(cfg.cenarios) !== JSON.stringify({ 'pdf+video': { pontos: { pdf: 60, video: 40 } }, 'ppt+video': { pontos: { ppt: 50, video: 50 } } })) throw new Error('combinações não salvas: ' + JSON.stringify(cfg.cenarios))
if (!cfg.rubricas.pdf || !cfg.rubricas.ppt || !cfg.rubricas.video) throw new Error('rubricas por parte não salvas')
passo('configurações: 5 combinações (3 rejeitadas), soma 100 obrigatória, PDF + Vídeo 60/40 e PPT + Vídeo 50/50 salvos')
await w.getByTestId('situacao-claude-code').getByText('Instalado (versão 9.9.9)').waitFor()
await w.getByTestId('situacao-claude-code').getByText('Conectado à sua conta Claude').waitFor()
await w.getByRole('radio', { name: /Chave de API/ }).click()
await w.getByText('sem chave').first().waitFor() // a primeira é a da Anthropic; a outra é a do Gemini
await w.getByRole('radio', { name: /Plano Claude/ }).click()
await w.getByTestId('situacao-claude-code').waitFor()
passo('IA: plano Claude (Claude Code) é o padrão, detectado e conectado; dá para trocar para chave de API')

/* 4. Projeto com PDF e vídeo por link (PDF e PPT juntos são recusados) */
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByRole('link', { name: 'Novo projeto' }).first().click()
await w.getByLabel('Nome do projeto').fill('Horta que conversa')
if (await w.getByLabel(/Nome do estudante|NRE|Ano escolar|Status/).count()) throw new Error('cadastro ainda pede mais que o nome do projeto')
passo('cadastro de projeto pede só o nome do projeto')
await w.getByLabel('PDF (trabalho escrito)').setInputFiles(pdf)
await w.getByLabel('Apresentação (PPT)').setInputFiles(pptVelho)
await w.getByRole('radio', { name: /^Link/ }).check()
await w.getByLabel('Link do vídeo').fill('https://youtu.be/exemplo123')
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByText(/Arquivos .ppt antigos não são aceitos/).first().waitFor()
passo('apresentação .ppt antiga é recusada com orientação')
await w.getByLabel('Apresentação (PPT)').setInputFiles(pptx)
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByText('Envie o PDF ou o PPT, não os dois. Remova um deles.').waitFor()
if (dados().projetos.length) throw new Error('projeto com PDF e PPT foi gravado')
passo('PDF e PPT juntos são recusados no cadastro')
await w.getByRole('button', { name: 'Cancelar troca' }).nth(1).click()
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByRole('heading', { name: 'Horta que conversa' }).waitFor()
const proj = dados().projetos[0]
if (!fs.existsSync(path.join(pasta, 'anexos', proj.id, 'pdf.pdf')) || proj.ppt) throw new Error('anexos errados')
if (proj.video?.tipo !== 'link' || proj.video.endereco !== 'https://youtu.be/exemplo123') throw new Error('vídeo não salvo como link: ' + JSON.stringify(proj.video))
await w.getByText(/PDF 60 · Vídeo 40/).waitFor()
passo('projeto cadastrado com PDF + vídeo; PDF copiado para a pasta, vídeo guardado como link; vale 60/40')
await foto(w, '04-projeto')

/* 5. Correção por parte */
await w.getByRole('button', { name: 'Criar avaliação' }).first().click()
await w.waitForURL(/revisar/)
await w.getByRole('button', { name: 'Avaliar PDF com IA' }).click()
await w.getByRole('log', { name: 'Andamento da correção' }).getByText('Nota entregue.').waitFor()
await w.getByText(/Sugestão da IA aplicada no PDF/).first().waitFor()
const pedido = JSON.parse(fs.readFileSync(logClaude, 'utf8'))
if (!pedido.arquivos.includes('documento-1.pdf') || !pedido.args.includes('--json-schema') || !pedido.args.join(' ').includes('--tools Read')) throw new Error('pedido ao Claude Code inesperado: ' + JSON.stringify(pedido.args) + pedido.arquivos)
await foto(w, '05-console-claude-code')
passo('Avaliar com IA pelo Claude Code: lê o PDF numa pasta temporária, mostra o andamento e aplica a nota')
// Nível máximo em todos os critérios das duas partes, pelo teclado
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
if (JSON.stringify(av.distribuicao) !== JSON.stringify({ pdf: 60, video: 40 })) throw new Error('distribuição errada: ' + JSON.stringify(av.distribuicao))
if (!av.partes.pdf || av.partes.ppt || !av.partes.video) throw new Error('partes erradas na avaliação: ' + Object.keys(av.partes))
if (!(av.notaFinal > 0 && av.notaFinal <= 100)) throw new Error('nota final inválida: ' + av.notaFinal)
passo(`avaliação de PDF + vídeo salva (nota final ${av.notaFinal})`)

/* 6. Troca o PDF pelo PPT: a nota segue PPT + Vídeo (50/50) */
const editar = async () => {
  await w.goto(`app://ideathon/projetos/${proj.id}/editar`).catch(() => {})
  await w.getByRole('heading', { name: 'Editar projeto' }).waitFor()
}
await editar()
await w.getByRole('button', { name: 'Remover' }).first().click()
await w.getByLabel('Apresentação (PPT)').setInputFiles(pptx)
await w.getByRole('button', { name: 'Salvar alterações' }).click()
await w.getByRole('tab', { name: 'Visão geral' }).click()
await w.getByText(/PPT 50 · Vídeo 50/).waitFor()
const av2 = dados().avaliacoes[0]
if (JSON.stringify(av2.distribuicao) !== JSON.stringify({ ppt: 50, video: 50 }) || !(av2.notaFinal > 0 && av2.notaFinal <= 50)) throw new Error('nota não recalculada: ' + av2.notaFinal + ' ' + JSON.stringify(av2.distribuicao))
passo(`trocando o PDF pelo PPT, vale PPT 50 + Vídeo 50 e a nota é recalculada (${av2.notaFinal}, PPT ainda sem correção)`)

/* 7. Sem o vídeo: rejeitado pelo programa; com o vídeo de volta, volta para correção */
await editar()
await w.getByLabel('Link do vídeo').fill('')
await w.getByRole('button', { name: 'Salvar alterações' }).click()
await w.getByRole('tab', { name: 'Visão geral' }).click()
await w.getByText('Projeto rejeitado: veio só o PPT. É preciso o PDF ou o PPT junto com o vídeo.').waitFor()
const av3 = dados().avaliacoes[0]
if (av3.status !== 'rejeitado' || !av3.rejeitadoAutomatico || av3.notaFinal !== null || dados().projetos[0].status !== 'rejeitado') throw new Error('não rejeitou sem o vídeo: ' + JSON.stringify(av3))
await w.goto(`app://ideathon/avaliacoes/${av3.id}/revisar`).catch(() => {})
await w.getByRole('link', { name: 'Editar arquivos do projeto' }).waitFor()
await foto(w, '07-rejeitado')
passo('sem o vídeo, o projeto é rejeitado pelo programa e a revisão mostra o motivo')
await editar()
await w.getByRole('radio', { name: /^Link/ }).check()
await w.getByLabel('Link do vídeo').fill('https://youtu.be/exemplo123')
await w.getByRole('button', { name: 'Salvar alterações' }).click()
await w.getByRole('tab', { name: 'Visão geral' }).click()
await w.getByText(/PPT 50 · Vídeo 50/).waitFor()
const av4 = dados().avaliacoes[0]
if (av4.status !== 'em_avaliacao' || av4.rejeitadoAutomatico) throw new Error('não voltou para correção: ' + JSON.stringify(av4))
passo('com o vídeo de volta, a avaliação volta para correção')

/* 8. Projeto só com PDF: rejeitado ao criar a avaliação */
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByRole('link', { name: 'Novo projeto' }).first().click()
await w.getByLabel('Nome do projeto').fill('Horta que conversa')
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByText('Já existe um projeto chamado "Horta que conversa". Use outro nome.').waitFor()
passo('nome de projeto repetido é recusado')
await w.getByLabel('Nome do projeto').fill('Só o trabalho')
await w.getByLabel('PDF (trabalho escrito)').setInputFiles(pdf)
await w.getByRole('button', { name: 'Cadastrar projeto' }).click()
await w.getByRole('heading', { name: 'Só o trabalho' }).waitFor()
await w.getByRole('button', { name: 'Criar avaliação' }).first().click()
await w.getByText('Projeto rejeitado: veio só o PDF. É preciso o PDF ou o PPT junto com o vídeo.').first().waitFor()
if (/revisar/.test(w.url())) throw new Error('abriu a revisão de um projeto rejeitado')
const so = dados().avaliacoes.find((a) => a.projetoId === dados().projetos[0].id)
if (so?.status !== 'rejeitado' || so.notaFinal !== null || !so.rejeitadoAutomatico) throw new Error('não rejeitou o projeto só com PDF: ' + JSON.stringify(so))
if (!dados().historico.some((h) => h.avaliacaoId === so.id && h.acao === 'rejeitada')) throw new Error('rejeição fora do histórico')
passo('projeto só com PDF é rejeitado ao criar a avaliação, sem nota e com registro no histórico')

/* 9. Backup */
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByText(pasta).waitFor()
await w.getByRole('button', { name: 'Salvar cópia de segurança' }).click()
await w.getByText(/Cópia salva em/).waitFor()
const conteudo = unzipSync(fs.readFileSync(backup))
if (!conteudo['ideathon-dados.json'] || conteudo[`anexos/${proj.id}/pdf.pdf`] || !conteudo[`anexos/${proj.id}/ppt.pptx`]) throw new Error('backup incompleto: ' + Object.keys(conteudo))
passo('cópia de segurança .zip com dados e anexos (o PDF removido não volta)')
await app.close()

/* 10. Reabre: dados continuam */
;({ app, janela: w } = await abrir())
await w.getByRole('heading', { name: 'Olá, Lucas' }).waitFor()
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByText('Horta que conversa').first().waitFor()
await w.getByText('PPT + Vídeo').first().waitFor()
passo('ao reabrir, os dados continuam lá')
if (await w.getByRole('combobox', { name: 'Ano escolar' }).count() || await w.getByText(/estudante ou NRE|Ano e arquivos/).count()) throw new Error('sobras do cadastro antigo na lista de projetos')
await w.getByRole('searchbox', { name: 'Buscar projeto' }).waitFor()
passo('lista de projetos sem filtro de ano, sem coluna de ano e com busca só por projeto')
const errosAntes = erros.length
const status404 = await w.evaluate(() => fetch('/assets/de-outra-versao.js').then((r) => r.status))
await w.waitForTimeout(300); erros.splice(errosAntes) // o 404 esperado aparece no console
if (status404 !== 404) throw new Error('arquivo inexistente não deu 404: ' + status404)
passo('arquivo que não existe dá 404 em vez de abrir o index.html no lugar')

/* 11. Troca para pasta vazia: copia os dados */
await app.evaluate((_e, p) => { globalThis.__pasta = p }, pasta2)
await w.getByRole('link', { name: 'Configurações' }).first().click()
await w.getByRole('button', { name: 'Trocar de pasta' }).click()
await w.getByText(/copiados para a nova pasta/).waitFor()
if (!fs.existsSync(path.join(pasta2, 'ideathon-dados.json')) || !fs.existsSync(path.join(pasta2, 'anexos', proj.id, 'ppt.pptx'))) throw new Error('não copiou')
passo('trocar para pasta vazia copia dados e anexos')

/* 12. Restaurar cópia */
fs.rmSync(path.join(pasta2, 'anexos', proj.id, 'ppt.pptx'))
fs.writeFileSync(path.join(pasta2, 'anexos', proj.id, 'pdf.pdf'), '%PDF sobra')
await w.getByRole('button', { name: 'Restaurar uma cópia' }).click()
await w.getByRole('button', { name: 'Escolher arquivo e restaurar' }).click()
await w.getByText('Cópia de segurança restaurada.').waitFor()
if (!fs.readdirSync(pasta2).some((f) => f.startsWith('antes-de-restaurar-'))) throw new Error('sem cópia automática antes de restaurar')
const restaurados = fs.readdirSync(path.join(pasta2, 'anexos', proj.id)).sort().join(',')
if (restaurados !== 'ppt.pptx') throw new Error('anexos restaurados errados: ' + restaurados)
passo('restaurar cópia guarda o estado anterior e repõe os anexos exatamente')

/* 12b. Dados da versão com o nome antigo: pasta e cópia de segurança continuam abrindo */
const pasta3 = path.join(tmp, 'pasta antiga')
fs.mkdirSync(pasta3)
const jsonAtual = fs.readFileSync(path.join(pasta2, 'ideathon-dados.json'))
fs.writeFileSync(path.join(pasta3, 'notamilho-dados.json'), jsonAtual)
fs.writeFileSync(path.join(pasta3, 'notamilho-dados.json.anterior'), jsonAtual)
await app.evaluate((_e, p) => { globalThis.__pasta = p }, pasta3)
await w.getByRole('button', { name: 'Trocar de pasta' }).click()
await w.getByText('Abrimos os dados que já estavam nessa pasta.').waitFor()
const nomes3 = fs.readdirSync(pasta3).sort().join(',')
if (nomes3 !== 'ideathon-dados.json,ideathon-dados.json.anterior') throw new Error('não renomeou o arquivo de dados antigo: ' + nomes3)
await w.getByRole('link', { name: 'Projetos' }).first().click()
await w.getByText('Horta que conversa').first().waitFor()
await w.getByRole('link', { name: 'Configurações' }).first().click()
const z = unzipSync(fs.readFileSync(backup))
z['notamilho-dados.json'] = z['ideathon-dados.json']; delete z['ideathon-dados.json']
fs.writeFileSync(backup, zipSync(z))
await w.getByRole('button', { name: 'Restaurar uma cópia' }).click()
await w.getByRole('button', { name: 'Escolher arquivo e restaurar' }).click()
// O aviso do passo anterior pode ainda estar na tela: espera os arquivos restaurados.
for (let i = 0; i < 100 && !fs.existsSync(path.join(pasta3, 'anexos', proj.id, 'ppt.pptx')); i++) await new Promise((r) => setTimeout(r, 100))
if (!fs.existsSync(path.join(pasta3, 'anexos', proj.id, 'ppt.pptx')) || fs.existsSync(path.join(pasta3, 'notamilho-dados.json'))) throw new Error('não restaurou a cópia antiga')
passo('pasta e cópia de segurança com o nome antigo abrem e passam para o nome novo')
await app.close()

/* 13. Texto dos slides para a IA */
const { createRequire } = await import('node:module')
const ia = createRequire(import.meta.url)('../electron/ia.cjs')
const texto = ia.textoDaApresentacao('pptx', fs.readFileSync(pptx))
if (!/Slide 1\nHorta que conversa/.test(texto) || !/Slide 2\nSensores de umidade/.test(texto)) throw new Error('texto dos slides: ' + texto)
passo('texto dos slides (.pptx) extraído em ordem para a IA')

const relevantes = erros.filter((e) => !/Autofill|DevTools/.test(e))
if (relevantes.length) { console.log('Erros no console:', relevantes); process.exit(1) }
console.log(`\n${ok} passos ok`)
fs.rmSync(tmp, { recursive: true, force: true })
