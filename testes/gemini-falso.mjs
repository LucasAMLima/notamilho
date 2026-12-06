/**
 * Servidor falso da API do Gemini (só o que o Ideathon usa): envio de arquivo em duas etapas,
 * consulta e exclusão do arquivo, e generateContent com resposta em JSON.
 * Usado por testes/gemini.mjs e pelo teste do programa (IDEATHON_GEMINI_URL).
 */
import http from 'node:http'

/** falhar(modelo, n, chave): status de erro para a n-ésima avaliação (com esquema) daquele modelo, ou null para responder. */
export async function iniciarGeminiFalso({ resposta, processamentos = 1, falhar = () => null } = {}) {
  const contagem = new Map()
  const pedidos = []
  const arquivos = new Map()
  let n = 0
  const srv = http.createServer(async (req, res) => {
    const partes = []
    for await (const p of req) partes.push(p)
    const corpo = Buffer.concat(partes)
    const url = new URL(req.url, 'http://x')
    const json = (st, obj) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)) }
    const reg = { metodo: req.method, caminho: url.pathname, chave: req.headers['x-goog-api-key'] ?? url.searchParams.get('key'), tamanho: corpo.length }
    pedidos.push(reg)
    if (!CHAVES_VALIDAS.includes(reg.chave)) return json(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } })

    // 1) início do envio resumível
    if (req.method === 'POST' && /\/upload\/v1(beta)?\/files$/.test(url.pathname)) {
      const meta = JSON.parse(corpo.toString() || '{}')
      reg.meta = meta
      res.writeHead(200, { 'x-goog-upload-url': `http://127.0.0.1:${srv.address().port}/envio/${++n}`, 'x-goog-upload-status': 'active' })
      return res.end()
    }
    // 2) bytes do vídeo + finalizar
    if (req.method === 'POST' && url.pathname.startsWith('/envio/')) {
      const nome = `files/video${url.pathname.split('/').pop()}`
      const f = { name: nome, uri: `https://generativelanguage.googleapis.com/v1beta/${nome}`, mimeType: 'video/mp4', state: 'PROCESSING', sizeBytes: String(corpo.length), restantes: processamentos }
      arquivos.set(nome, f)
      res.writeHead(200, { 'content-type': 'application/json', 'x-goog-upload-status': 'final' })
      const { restantes: _r, ...pub } = f
      return res.end(JSON.stringify({ file: pub }))
    }
    const mArq = url.pathname.match(/\/v1(?:beta)?\/(files\/[^/:]+)$/)
    if (mArq && req.method === 'GET') {
      const f = arquivos.get(mArq[1])
      if (!f) return json(404, { error: { code: 404, message: 'not found', status: 'NOT_FOUND' } })
      if (f.restantes-- <= 0) f.state = 'ACTIVE'
      const { restantes: _r, ...pub } = f
      return json(200, pub)
    }
    if (mArq && req.method === 'DELETE') { arquivos.delete(mArq[1]); return json(200, {}) }

    const mGen = url.pathname.match(/\/v1(?:beta)?\/models\/([^/:]+):generateContent$/)
    if (mGen && req.method === 'POST') {
      const pedido = JSON.parse(corpo.toString())
      reg.modelo = mGen[1]
      reg.pedido = pedido
      if (mGen[1] === 'modelo-inexistente') return json(404, { error: { code: 404, message: 'models/modelo-inexistente is not found', status: 'NOT_FOUND' } })
      if (pedido.generationConfig?.responseJsonSchema) {
        const n = (contagem.get(mGen[1]) ?? 0) + 1
        contagem.set(mGen[1], n)
        const st = falhar(mGen[1], n, reg.chave)
        if (st) { reg.falhou = st; return json(st, { error: { code: st, message: 'The model is overloaded. Please try again later.', status: 'UNAVAILABLE' } }) }
      }
      const texto = typeof resposta === 'function' ? resposta(pedido) : JSON.stringify(resposta ?? { ok: true })
      return json(200, { candidates: [{ content: { role: 'model', parts: [{ text: texto }] }, finishReason: 'STOP' }], usageMetadata: { totalTokenCount: 12345 }, modelVersion: mGen[1] })
    }
    json(404, { error: { code: 404, message: `rota falsa desconhecida ${req.method} ${url.pathname}`, status: 'NOT_FOUND' } })
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${srv.address().port}`, pedidos, arquivos, fechar: () => new Promise((ok) => srv.close(ok)) }
}

/**
 * Chaves FALSAS, montadas na hora para não parecerem chaves de verdade no código (o gitleaks
 * do CI procura chaves reais e não deve ter falso alarme). Só servem para o servidor falso acima.
 */
export const chaveFalsa = (nome) => ['AI', 'za', nome.padEnd(35, '0')].join('')
export const CHAVE_FALSA = chaveFalsa('ChaveFalsaDeTeste')
export const CHAVE_FALSA_2 = chaveFalsa('ChaveFalsaDeTeste2')
const CHAVES_VALIDAS = [CHAVE_FALSA, CHAVE_FALSA_2]
