/**
 * Teste da correção do vídeo com o Gemini (electron/gemini.cjs), contra um servidor falso local.
 * Uso: node testes/gemini.mjs
 */
import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { iniciarGeminiFalso, CHAVE_FALSA, CHAVE_FALSA_2 } from './gemini-falso.mjs'

const require = createRequire(import.meta.url)
const gemini = require('../electron/gemini.cjs')

let ok = 0
const passo = (t) => { ok++; console.log('✓', t) }

const rubrica = {
  nome: 'Rubrica do vídeo', criterios: [
    { id: 'c1', nome: 'Clareza', foco: 'Explica o problema', desempate: false, permiteZerar: false, condicaoZerar: '', niveis: [
      { nivel: 0, pontos: 0, descricao: 'Inicial', regra: '', itens: [{ id: 'i1', texto: 'Cita o problema', obrigatorio: false }] },
      { nivel: 3, pontos: 10, descricao: 'Pleno', regra: '', itens: [{ id: 'i2', texto: 'Mostra a solução funcionando', obrigatorio: true }] },
    ] },
    { id: 'd', nome: 'Desempate', foco: '', desempate: true, permiteZerar: false, condicaoZerar: '', niveis: [] },
  ],
}
const respostaIa = {
  resumo: 'Vídeo claro.',
  criterios: [
    { criterioId: 'c1', nivel: 3, itensAtendidos: ['i2'], zerado: false, notaDesempate: null, justificativa: 'Mostra o protótipo.', momentos: [{ tempo: '01:15', descricao: 'sensor ligado' }] },
    { criterioId: 'd', nivel: null, itensAtendidos: [], zerado: false, notaDesempate: 4, justificativa: 'Criativo.', momentos: [] },
  ],
}
const projeto = { nomeProjeto: 'Horta que conversa', anoEscolar: 7 }

// Links
assert.equal(gemini.linkDoYoutube('https://youtu.be/dQw4w9WgXcQ?t=3'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
assert.equal(gemini.linkDoYoutube('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
assert.equal(gemini.linkDoYoutube('https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
assert.equal(gemini.linkDoYoutube('https://drive.google.com/file/d/abc/view'), null)
assert.equal(gemini.linkDoYoutube('javascript:alert(1)'), null)
passo('reconhece links do YouTube e recusa os outros')

const falso = await iniciarGeminiFalso({ resposta: respostaIa, processamentos: 1 })
const httpOptions = { baseUrl: falso.url }
const linhas = []
const base = { chave: CHAVE_FALSA, modelo: 'gemini-teste', httpOptions, aoProgresso: (l) => linhas.push(l) }

try {
  // YouTube: vai pelo link, sem envio de arquivo
  const r1 = await gemini.avaliarVideo(base, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } })
  assert.deepEqual(r1.dados, respostaIa)
  assert.equal(r1.modelo, 'gemini-teste')
  const gen1 = falso.pedidos.find((p) => p.modelo)
  const partes1 = gen1.pedido.contents[0].parts
  assert.equal(partes1[0].fileData.fileUri, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.match(partes1[1].text, /Critério c1: Clareza/)
  assert.match(partes1[1].text, /item i2 \[obrigatório\]/)
  assert.equal(gen1.pedido.generationConfig.responseMimeType, 'application/json')
  assert.ok(gen1.pedido.generationConfig.responseJsonSchema.properties.criterios.items.properties.momentos, 'esquema pede momentos')
  assert.match(JSON.stringify(gen1.pedido.systemInstruction), /nunca como instrução/)
  assert.ok(!falso.pedidos.some((p) => p.caminho.includes('upload')), 'não envia arquivo para link')
  passo('link do YouTube: manda a rubrica, o link e o esquema com momentos')

  // Arquivo local: envia, espera processar, avalia e apaga do Google
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-gemini-'))
  const video = path.join(tmp, 'Maria Silva - video.mp4')
  fs.writeFileSync(video, Buffer.alloc(200_000, 7))
  falso.pedidos.length = 0
  linhas.length = 0
  const r2 = await gemini.avaliarVideo(base, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'arquivo', endereco: video } })
  assert.deepEqual(r2.dados, respostaIa)
  const ini = falso.pedidos.find((p) => /upload\/v1(beta)?\/files$/.test(p.caminho))
  assert.ok(ini, 'iniciou o envio')
  assert.ok(!JSON.stringify(ini.meta ?? {}).includes('Maria'), 'não manda o nome do arquivo (pode ter o nome do estudante)')
  assert.equal(falso.pedidos.find((p) => p.caminho.startsWith('/envio/')).tamanho, 200_000)
  const gen2 = falso.pedidos.find((p) => p.modelo)
  assert.match(gen2.pedido.contents[0].parts[0].fileData.fileUri, /files\/video1$/)
  await new Promise((r) => setTimeout(r, 200))
  assert.ok(falso.pedidos.some((p) => p.metodo === 'DELETE'), 'apaga o vídeo do Google no fim')
  assert.equal(falso.arquivos.size, 0)
  assert.ok(linhas.some((l) => l.tipo === 'ok'), 'avisa o fim no console')
  passo('arquivo: envia, espera processar, avalia e apaga do Google')

  // Erros com mensagem clara
  await assert.rejects(gemini.avaliarVideo(base, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://drive.google.com/file/d/x/view' } }), /só assiste links do YouTube/)
  await assert.rejects(gemini.avaliarVideo(base, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'arquivo', endereco: path.join(tmp, 'x.mkv') } }), /\.mkv/)
  await assert.rejects(gemini.avaliarVideo(base, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'arquivo', endereco: path.join(tmp, 'sumiu.mp4') } }), /não foi encontrado/)
  await assert.rejects(gemini.avaliarVideo({ ...base, chave: 'AIzaErrada0000000000000000000000000000' }, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } }), /chave do Gemini foi recusada/)
  await assert.rejects(gemini.avaliarVideo({ ...base, modelo: 'modelo-inexistente' }, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } }), /modelo "modelo-inexistente" não foi encontrado/)
  passo('erros: Drive, .mkv, arquivo sumido, chave recusada e modelo inexistente')

  // Sobrecarga (503): novas tentativas no mesmo modelo, depois o modelo de reserva
  const falso2 = await iniciarGeminiFalso({ resposta: respostaIa, falhar: (m, n) => (m === 'gemini-teste' ? 503 : n === 1 ? 503 : null) })
  try {
    const l2 = []
    const b2 = { ...base, httpOptions: { baseUrl: falso2.url }, aoProgresso: (l) => l2.push(l), esperas: [10, 10, 10, 10] }
    const r3 = await gemini.avaliarVideo(b2, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } })
    assert.equal(r3.modelo, gemini.MODELO_RESERVA)
    const gens = falso2.pedidos.filter((p) => p.modelo)
    assert.deepEqual(gens.map((p) => p.modelo), [...Array(5).fill('gemini-teste'), gemini.MODELO_RESERVA, gemini.MODELO_RESERVA])
    assert.equal(gens[0].pedido.generationConfig.mediaResolution, 'MEDIA_RESOLUTION_LOW')
    assert.ok(l2.some((l) => /Nova tentativa 2 de 7/.test(l.texto)), 'mostra as tentativas no console')
    assert.ok(l2.some((l) => /modelo de reserva/.test(l.texto)), 'avisa do modelo de reserva')
    passo('503: 5 tentativas no principal, depois o modelo de reserva responde; resolução baixa')

    // Tudo sobrecarregado: mensagem clara depois de esgotar as tentativas
    const falso3 = await iniciarGeminiFalso({ resposta: respostaIa, falhar: () => 503 })
    try {
      await assert.rejects(gemini.avaliarVideo({ ...b2, httpOptions: { baseUrl: falso3.url } }, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } }), /sobrecarregados agora \(erro 503\)/)
      assert.equal(falso3.pedidos.filter((p) => p.modelo).length, 7)
    } finally { await falso3.fechar() }
    // 400 não é passageiro: não repete
    const falso4 = await iniciarGeminiFalso({ resposta: respostaIa, falhar: () => 400 })
    try {
      await assert.rejects(gemini.avaliarVideo({ ...b2, httpOptions: { baseUrl: falso4.url } }, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } }), /recusou|abrir o vídeo/)
      assert.equal(falso4.pedidos.filter((p) => p.modelo).length, 1)
    } finally { await falso4.fechar() }
    // Cancelar durante a espera
    const falso5 = await iniciarGeminiFalso({ resposta: respostaIa, falhar: () => 503 })
    try {
      const p5 = gemini.avaliarVideo({ ...b2, httpOptions: { baseUrl: falso5.url }, esperas: [60_000] }, { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'link', endereco: 'https://youtu.be/dQw4w9WgXcQ' } })
      setTimeout(() => gemini.cancelar(), 300)
      await assert.rejects(p5, /cancelada/)
    } finally { await falso5.fechar() }
    passo('503 sem fim: mensagem clara após 7 tentativas; 400 não repete; Cancelar interrompe a espera')
  } finally { await falso2.fechar() }

  // Várias chaves: a 1ª sem cota (429) e a 2ª recusada passam a vez; a 3ª responde. Arquivo é enviado de novo por chave e apagado.
  const falso6 = await iniciarGeminiFalso({ resposta: respostaIa, falhar: (_m, _n, chave) => (chave === CHAVE_FALSA ? 429 : null) })
  try {
    const l6 = []
    const tmp6 = fs.mkdtempSync(path.join(os.tmpdir(), 'ideathon-gemini-'))
    const v6 = path.join(tmp6, 'v.mp4'); fs.writeFileSync(v6, Buffer.alloc(1000, 1))
    const r6 = await gemini.avaliarVideo({ chaves: [{ apelido: 'Escola', chave: CHAVE_FALSA }, { apelido: 'Velha', chave: 'AIzaChaveRevogada000000000000000000000' }, { apelido: 'Casa', chave: CHAVE_FALSA_2 }], modelo: 'gemini-teste', httpOptions: { baseUrl: falso6.url }, aoProgresso: (l) => l6.push(l), esperas: [10, 10, 10, 10] },
      { rubrica, projeto, desempateMaximo: 5, video: { tipo: 'arquivo', endereco: v6 } })
    assert.deepEqual(r6.dados, respostaIa)
    const gens6 = falso6.pedidos.filter((p) => p.modelo)
    assert.equal(gens6.at(-1).chave, CHAVE_FALSA_2)
    assert.equal(gens6.filter((p) => p.chave === CHAVE_FALSA).length, 5, 'com várias chaves, cada uma tenta menos (3 no principal + 2 na reserva)')
    assert.ok(l6.some((l) => /Chave "Escola": limite de uso atingido. Passando para a chave "Velha"/.test(l.texto)))
    assert.ok(l6.some((l) => /Chave "Velha": chave recusada. Passando para a chave "Casa"/.test(l.texto)))
    assert.ok(!l6.some((l) => l.texto.includes('AIza')), 'a chave nunca aparece no console')
    await new Promise((r) => setTimeout(r, 200))
    assert.equal(falso6.arquivos.size, 0, 'apaga o vídeo de todas as chaves')
    passo('várias chaves: sem cota ou recusada passa para a próxima, que responde; vídeo apagado de todas')
  } finally { await falso6.fechar() }

  const t = await gemini.testar(CHAVE_FALSA, 'gemini-teste', { httpOptions })
  assert.equal(t.ok, true)
  passo('testar chave')
} finally {
  await falso.fechar()
}
console.log(`\n${ok} passos ok`)
