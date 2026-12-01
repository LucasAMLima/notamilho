import { chromium } from 'playwright-core'
import AxeBuilder from '@axe-core/playwright'
import { zipSync, strToU8 } from '/home/user/banca-agrinho/node_modules/fflate/esm/index.mjs'
import fs from 'fs'

const BASE = 'http://localhost:4173'
const OUT = '/home/user/e2e/shots'
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true })
const page = await ctx.newPage()
const erros = []
page.on('console', (m) => m.type() === 'error' && erros.push(`${page.url()} :: ${m.text()}`))
page.on('pageerror', (e) => erros.push(`${page.url()} :: PAGEERROR ${e.message}`))
const log = (...a) => console.log('✓', ...a)
const axeRes = {}
async function axe(nome) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  axeRes[nome] = r.violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(' | ')}`)
}

// J4: login com erro, depois admin
await page.goto(BASE + '/projetos')
await page.waitForURL('**/entrar'); log('redireciona sem sessão para /entrar')
await page.getByRole('button', { name: 'Entrar' }).click()
await page.getByText('Digite um e-mail válido').waitFor(); log('validação inline do login')
await axe('entrar')
await page.getByLabel('E-mail').fill('coordenacao@exemplo.org')
await page.getByLabel('Senha').fill('errada')
await page.getByRole('button', { name: 'Entrar' }).click()
await page.getByText('E-mail ou senha incorretos').waitFor(); log('erro de credencial')
await page.getByLabel('Senha').fill('agrinho123')
await page.getByRole('button', { name: 'Entrar' }).click()
await page.getByRole('heading', { name: /Olá, Coordenação/ }).waitFor(); log('login admin → início')
await page.getByText('Projetos com nota revisada').waitFor()
await page.waitForTimeout(600)
await page.screenshot({ path: `${OUT}/inicio-1280.png`, fullPage: true })
await axe('inicio')

// J3: contador clicável → lista filtrada
await page.getByRole('link', { name: /Pendentes/ }).click()
await page.waitForURL('**/projetos?status=pendente')
await page.getByText(/encontrados/).waitFor(); log('contador abre lista filtrada:', await page.getByText(/encontrados/).first().textContent())
await page.reload(); await page.getByText(/encontrados/).waitFor()
log('N5 filtro sobrevive ao recarregar:', await page.getByRole('combobox', { name: 'Status' }).inputValue())
await page.getByRole('combobox', { name: 'Status' }).selectOption('')
await page.getByText(/157 cadastrados/).waitFor(); log('157 projetos')
await page.getByRole('button', { name: 'Próxima página' }).click()
await page.getByText('Página 2 de 7').waitFor(); log('paginação na URL:', new URL(page.url()).search)
await page.getByRole('button', { name: /^Nota/ }).click(); await page.waitForTimeout(500); log('ordenação por nota')
await page.getByRole('searchbox').fill('horta'); await page.waitForTimeout(700)
log('busca:', await page.getByText(/encontrados/).first().textContent())
await page.screenshot({ path: `${OUT}/projetos-1280.png`, fullPage: true })
await axe('projetos')
await page.getByRole('searchbox').fill('')

// J1: cadastrar projeto Scratch com .sb3 real
const pj = { targets: [
  { isStage: true, name: 'Stage', variables: { v1: ['pontos', 0] }, lists: {}, costumes: [{}], sounds: [{}], blocks: {} },
  { isStage: false, name: 'Abelha', variables: {}, lists: { l1: ['flores', []] }, costumes: [{}, {}], sounds: [{}], blocks: {
    a: { opcode: 'event_whenflagclicked', next: 'b', topLevel: true }, b: { opcode: 'motion_gotoxy', next: 'c' }, c: { opcode: 'control_forever', next: 'd' }, d: { opcode: 'looks_sayforsecs', next: null },
    e: { opcode: 'procedures_definition', next: null, topLevel: true } } },
] }
fs.writeFileSync('/tmp/abelha.sb3', zipSync({ 'project.json': strToU8(JSON.stringify(pj)) }))
await page.goto(BASE + '/projetos/novo')
await page.getByRole('button', { name: 'Cadastrar projeto' }).click()
await page.getByText('Informe o nome do projeto').waitFor(); log('validação do formulário de projeto')
await axe('projeto-novo')
await page.getByLabel('Nome do projeto').fill('Abelhas do pomar')
await page.getByLabel('Nome do estudante').fill('Teste Estudante')
await page.getByLabel('Ano escolar').selectOption('8')
await page.getByText('Subcategoria: Subcategoria 2').waitFor(); log('subcategoria calculada')
await page.locator('input[type=file][accept=".sb3"]').setInputFiles('/tmp/abelha.sb3')
await page.getByRole('button', { name: 'Cadastrar projeto' }).click()
await page.getByRole('heading', { name: 'Abelhas do pomar' }).waitFor(); log('projeto criado')
const urlProjeto = page.url()
await page.goto(BASE + '/projetos/novo')
await page.getByRole('combobox', { name: /Rubrica/ }).locator('option', { hasText: 'Programação em Scratch' }).waitFor({ state: 'attached' })
await page.getByLabel('Nome do projeto').fill('Abelhas do pomar'); await page.getByLabel('Nome do estudante').fill('Teste Estudante')
await page.getByLabel('Ano escolar').selectOption('8'); await page.locator('input[type=file][accept=".sb3"]').setInputFiles('/tmp/abelha.sb3')
await page.getByRole('button', { name: 'Cadastrar projeto' }).click()
await page.getByText(/Projetos com o mesmo nome precisam ser de estudantes diferentes/).waitFor(); log('E2 bloqueia mesmo projeto do mesmo estudante')
await page.getByLabel('Nome do estudante').fill('Outra Estudante')
await page.getByRole('button', { name: 'Cadastrar projeto' }).click()
await page.getByRole('heading', { name: 'Abelhas do pomar' }).waitFor(); log('mesmo nome, outro estudante: permitido')
await page.goto(urlProjeto); await page.getByRole('heading', { name: 'Abelhas do pomar' }).waitFor()
await page.getByRole('tab', { name: 'Análise Scratch' }).click()
await page.getByText('Blocos próprios').waitFor()
log('análise sb3:', (await page.locator('dl').first().innerText()).replace(/\n/g, ' '))
await page.screenshot({ path: `${OUT}/projeto-analise-1280.png`, fullPage: true })
await axe('projeto-detalhe')

// Nova avaliação → revisar
await page.getByRole('button', { name: 'Criar avaliação' }).first().click()
await page.waitForURL('**/revisar'); await page.getByText('Critério 1 de 7').waitFor(); log('avaliação criada, abre revisão')
const urlRevisao = page.url()
await page.keyboard.press('n'); await page.getByText('Critério 2 de 7').waitFor(); log('N1 tecla N avança')
await page.keyboard.press('p'); await page.getByText('Critério 1 de 7').waitFor(); log('N1 tecla P volta')
await page.keyboard.press('?'); await page.getByRole('dialog', { name: 'Atalhos de teclado' }).waitFor(); await page.keyboard.press('Escape'); log('N1 ajuda de atalhos')
await axe('revisar')
await page.getByRole('button', { name: 'Avaliar com IA' }).click()
await page.getByText('Sugestão da IA aplicada').waitFor({ timeout: 8000 }); log('IA aplicada')
const totalIA = await page.locator('.sticky.bottom-0 .num').first().textContent()
log('total após IA:', totalIA)
// zera critério 1 e troca nível do 3
await page.getByLabel('Zerar este critério').check()
await page.getByRole('button', { name: /Lógica/ }).click()
await page.keyboard.press('1')
await page.getByText('Pelos itens marcados, a regra indica').waitFor(); log('N3 sugestão aparece quando o nível não bate com os itens')
await page.getByRole('button', { name: 'Usar sugestão' }).click()
await page.getByText('O nível escolhido bate com os itens marcados').waitFor(); log('N3 usar sugestão')
await page.keyboard.press('1')
await page.getByRole('button', { name: /Desempate/ }).click()
await page.getByLabel('Nota livre de desempate').fill('9')
await page.getByRole('button', { name: 'Conclusão' }).click()
await page.getByRole('radio', { name: /Revisado/ }).check()
await page.waitForTimeout(700)
await page.reload(); await page.getByText('Restauramos um rascunho').waitFor(); log('N4 rascunho restaurado após recarregar')
await page.getByRole('button', { name: 'Conclusão' }).click()
const barra = (await page.locator('.sticky.bottom-0').innerText()).replace(/\n/g, ' ')
log('barra:', barra)
await page.screenshot({ path: `${OUT}/revisar-1280.png`, fullPage: false })
// tenta sair sem salvar
await page.getByRole('link', { name: 'Histórico' }).click()
await page.getByRole('dialog', { name: 'Sair sem salvar?' }).waitFor(); log('aviso de alterações não salvas')
await page.getByRole('button', { name: 'Continuar revisando' }).click()
await page.getByRole('button', { name: 'Salvar e próxima' }).click()
const toastTxt = await page.getByText(/Avaliação salva. Nota final: \d+/).textContent()
await page.waitForURL((u) => u.href.includes('/revisar') && u.href !== urlRevisao); log('N2 foi para a próxima avaliação')
await page.goto(urlRevisao); await page.getByText('Critério 1 de 7').waitFor()
log('E1 status após salvar:', await page.locator('header').getByText(/Revisado|Aguardando/).first().textContent())
const totalTela = barra.match(/^(\d+)/)[1]
log('salvo:', toastTxt, '| tela:', totalTela, toastTxt.includes(totalTela) ? '(igual ✔)' : '(DIFERENTE ✘)')
await page.getByRole('link', { name: 'Histórico' }).click()
await page.getByText('Revisão manual').first().waitFor(); log('histórico registra revisão')
await page.getByText('Correção pela IA').first().waitFor(); log('histórico registra IA')
await axe('historico')

// Avaliações + exportar
await page.goto(BASE + '/avaliacoes')
await page.getByRole('combobox', { name: 'Status' }).selectOption('revisado'); await page.waitForTimeout(500)
const dl = page.waitForEvent('download')
await page.getByRole('button', { name: /Exportar CSV/ }).click()
const d = await dl; const csv = fs.readFileSync(await d.path(), 'utf8')
log('CSV exportado:', csv.split('\n').length - 1, 'linhas; cabeçalho:', csv.split('\n')[0].slice(1, 120))
await page.waitForTimeout(800); await axe('avaliacoes')

// Rubricas: editar e salvar
await page.goto(BASE + '/rubricas')
await page.getByRole('link', { name: 'Abrir Programação em Scratch' }).click()
await page.getByRole('link', { name: 'Editar rubrica' }).waitFor(); log('E3 rubrica abre em leitura')
await axe('rubrica-ver')
await page.getByRole('link', { name: 'Editar rubrica' }).click()
await page.getByLabel('Versão').fill('2026.3')
await page.getByRole('button', { name: 'Salvar rubrica' }).click()
await page.getByText('Rubrica salva.').waitFor(); await page.getByRole('link', { name: 'Editar rubrica' }).waitFor(); log('rubrica salva e volta para leitura')
await axe('rubrica-editar')
await page.goto(BASE + '/usuarios')
await page.getByRole('combobox', { name: 'Perfil de Rui Esteves' }).selectOption('visualizador')
await page.getByRole('dialog', { name: 'Trocar perfil?' }).waitFor(); log('E4 confirmação de troca de perfil')
await page.getByRole('button', { name: 'Trocar para Visualizador' }).click()
await page.getByText('Perfil alterado para Visualizador').waitFor(); log('E4 perfil trocado após confirmar')
await page.goto(BASE + '/rubricas/nova')
await page.getByLabel('Texto da rubrica').fill('Rubrica de robótica\n- Objetivo\n- Montagem\n- Programação')
await page.getByRole('button', { name: 'Extrair critérios' }).click()
await page.getByText('Confira o que foi extraído').waitFor({ timeout: 6000 }); log('importação de rubrica (stub)')
await page.getByRole('button', { name: 'Salvar e abrir editor' }).click()
await page.waitForURL('**/editar'); log('rubrica nova salva')

// Usuários
await page.goto(BASE + '/usuarios')
await page.getByRole('button', { name: 'Novo usuário' }).click()
await page.getByLabel('Nome').fill('Pessoa Teste'); await page.getByLabel('E-mail').fill('teste@exemplo.org'); await page.getByLabel('Senha temporária').fill('Milharal-2026!')
await page.getByRole('button', { name: 'Criar usuário' }).click()
await page.getByText(/Pessoa Teste criado/).waitFor(); log('usuário criado')
await axe('usuarios')

// CSV import
fs.writeFileSync('/tmp/proj.csv', 'projeto;estudante;link;nre\nSite da horta;Ana Lima;https://github.com/ana/horta;Curitiba\nSem link;Bia;;')
await page.goto(BASE + '/projetos/novo')
await page.getByRole('button', { name: /Importar CSV/ }).click()
await page.locator('input[type=file][accept*=csv]').setInputFiles('/tmp/proj.csv')
await page.getByText('1 de 2 linhas').waitFor(); log('pré-visualização CSV')
await page.getByRole('button', { name: /Importar 1 projetos/ }).click()
await page.getByText('1 projetos importados').waitFor(); log('CSV importado')

// 404
await page.goto(BASE + '/nao-existe'); await page.getByRole('heading', { name: 'Página não encontrada' }).waitFor(); log('404')

// Responsivo
for (const w of [360, 768, 1280, 1920]) {
  await page.setViewportSize({ width: w, height: 900 })
  for (const [n, u] of [['projetos', '/projetos'], ['revisar', '/avaliacoes/a001/revisar'], ['inicio', '/']]) {
    await page.goto(BASE + (u === '/avaliacoes/a001/revisar' ? urlRevisao.replace(BASE, '') : u)); await page.waitForTimeout(900)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (over > 0) erros.push(`OVERFLOW ${n}@${w}: ${over}px`)
    await page.screenshot({ path: `${OUT}/${n}-${w}.png`, fullPage: n !== 'revisar' })
  }
}
log('telas 360/768/1280/1920 sem rolagem lateral (ver erros abaixo)')
await page.setViewportSize({ width: 360, height: 800 })
await page.goto(BASE + '/projetos'); await page.waitForTimeout(600)
await axe('projetos-360')
await page.getByRole('button', { name: 'Abrir menu' }).click()
await page.screenshot({ path: `${OUT}/menu-360.png` })
await page.keyboard.press('Escape'); log('menu móvel')

// Teclado: skip link
await page.setViewportSize({ width: 1280, height: 900 })
await page.goto(BASE + '/projetos'); await page.waitForTimeout(500)
await page.keyboard.press('Tab')
log('primeiro foco:', await page.evaluate(() => document.activeElement?.textContent?.trim()))

// Primeiro acesso
// N6: modo escuro
await page.getByRole('radio', { name: 'Escuro' }).click()
log('N6 html.dark =', await page.evaluate(() => document.documentElement.classList.contains('dark')))
for (const [n, u] of [['inicio', '/'], ['projetos', '/projetos'], ['revisar', urlRevisao.replace(BASE, '')], ['rubrica', '/rubricas/rub-scratch'], ['usuarios', '/usuarios'], ['historico', urlRevisao.replace(BASE, '').replace('revisar', 'historico')]]) {
  await page.goto(BASE + u); await page.waitForTimeout(900); await axe('escuro-' + n)
  await page.screenshot({ path: `${OUT}/escuro-${n}.png` })
}
await page.reload(); log('N6 tema persiste:', await page.evaluate(() => document.documentElement.classList.contains('dark')))
await page.getByRole('radio', { name: 'Claro' }).click()
await page.evaluate(() => localStorage.removeItem('notamilho:sessao'))
await page.goto(BASE + '/entrar')
await page.getByLabel('E-mail').fill('nova@exemplo.org'); await page.getByLabel('Senha').fill('temporaria1')
await page.getByRole('button', { name: 'Entrar' }).click()
await page.waitForURL('**/trocar-senha'); log('primeiro acesso força troca de senha')
await axe('trocar-senha')

console.log('\nAXE:'); for (const [k, v] of Object.entries(axeRes)) console.log(' ', k, v.length ? v : 'sem violações')
console.log('\nERROS DE CONSOLE / OVERFLOW:', erros.length ? erros : 'nenhum')
await browser.close()
