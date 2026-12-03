/**
 * Cópia de segurança em .zip: o arquivo de dados e os anexos (PDF e apresentação).
 * Feita em fluxo (stream), arquivo por arquivo. Vídeos não entram: o programa só guarda o caminho ou o link deles.
 */
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const { Zip, ZipPassThrough, ZipDeflate, Unzip, UnzipInflate } = require('fflate')

const ANEXO = /^anexos\/[A-Za-z0-9_-]{1,64}\/(pdf|ppt)\.[a-z0-9]{2,5}$/

async function listar(pasta, arqDados) {
  const itens = [arqDados]
  for (const p of await fsp.readdir(path.join(pasta, 'anexos')).catch(() => [])) {
    for (const f of await fsp.readdir(path.join(pasta, 'anexos', p)).catch(() => [])) {
      const rel = `anexos/${p}/${f}`
      if (ANEXO.test(rel)) itens.push(rel)
    }
  }
  return itens
}

exports.exportar = (pasta, arqDados, destino) => new Promise((resolve, reject) => {
  const saida = fs.createWriteStream(destino)
  saida.on('error', reject)
  saida.on('finish', resolve)
  const zip = new Zip((err, dados, fim) => {
    if (err) { saida.destroy(); reject(err); return }
    saida.write(dados)
    if (fim) saida.end()
  })
  ;(async () => {
    for (const rel of await listar(pasta, arqDados)) {
      // Texto comprime; PDF e .pptx já são comprimidos
      const entrada = rel === arqDados ? new ZipDeflate(rel, { level: 6 }) : new ZipPassThrough(rel)
      zip.add(entrada)
      await new Promise((res, rej) => {
        const ler = fs.createReadStream(path.join(pasta, ...rel.split('/')), { highWaterMark: 1024 * 1024 })
        ler.on('data', (c) => entrada.push(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)))
        ler.on('end', () => { entrada.push(new Uint8Array(0), true); res() })
        ler.on('error', rej)
      })
    }
    zip.end()
  })().catch((e) => { saida.destroy(); reject(e) })
})

/** Lê o .zip em fluxo e grava cada arquivo permitido em `destinoDir` (nomes conferidos). */
function extrair(origem, destinoDir, arqDados, nomesAntigos = []) {
  return new Promise((resolve, reject) => {
    const pendentes = []
    let dados = null
    const unzip = new Unzip((arq) => {
      // Cópias feitas com o nome antigo do programa trazem o arquivo de dados com outro nome.
      const nome = nomesAntigos.includes(arq.name) ? arqDados : arq.name
      if (nome !== arqDados && !ANEXO.test(nome)) return
      const alvo = path.join(destinoDir, ...nome.split('/'))
      fs.mkdirSync(path.dirname(alvo), { recursive: true })
      const out = fs.createWriteStream(alvo)
      const partes = nome === arqDados ? [] : null
      pendentes.push(new Promise((res, rej) => { out.on('finish', res); out.on('error', rej) }))
      arq.ondata = (err, chunk, fim) => {
        if (err) { reject(err); return }
        out.write(chunk)
        if (partes) partes.push(chunk)
        if (fim) { out.end(); if (partes) dados = Buffer.concat(partes) }
      }
      arq.start()
    })
    unzip.register(UnzipInflate)
    const ler = fs.createReadStream(origem, { highWaterMark: 1024 * 1024 })
    ler.on('data', (c) => { try { unzip.push(new Uint8Array(c.buffer, c.byteOffset, c.byteLength)) } catch { ler.destroy(); reject(new Error('Este arquivo não é uma cópia de segurança válida.')) } })
    ler.on('end', () => { try { unzip.push(new Uint8Array(0), true) } catch { reject(new Error('Este arquivo não é uma cópia de segurança válida.')); return } Promise.all(pendentes).then(() => resolve(dados), reject) })
    ler.on('error', reject)
  })
}

/** Restaura sobre a pasta atual. Antes, guarda o estado atual numa cópia automática dentro da pasta. */
exports.restaurar = async (origem, pasta, arqDados, nomesAntigos = []) => {
  const tmp = path.join(pasta, `.restaurando-${process.pid}`)
  await fsp.rm(tmp, { recursive: true, force: true })
  try {
    const dados = await extrair(origem, tmp, arqDados, nomesAntigos)
    if (!dados) throw new Error('Este .zip não é uma cópia de segurança do Ideathon.')
    let json
    try { json = JSON.parse(dados.toString('utf8')) } catch { throw new Error('A cópia de segurança está corrompida.') }
    if (!json || !Array.isArray(json.projetos) || !Array.isArray(json.rubricas)) throw new Error('A cópia de segurança está incompleta.')
    if (fs.existsSync(path.join(pasta, arqDados))) {
      const carimbo = new Date().toISOString().replace(/[:.]/g, '-')
      await exports.exportar(pasta, arqDados, path.join(pasta, `antes-de-restaurar-${carimbo}.zip`))
    }
    // Os anexos da cópia substituem a pasta de anexos inteira (o estado anterior ficou no zip acima).
    const anexosAtuais = path.join(pasta, 'anexos')
    const anexosVelhos = path.join(pasta, `.anexos-antigos-${process.pid}`)
    if (fs.existsSync(anexosAtuais)) await fsp.rename(anexosAtuais, anexosVelhos)
    try {
      if (fs.existsSync(path.join(tmp, 'anexos'))) await fsp.rename(path.join(tmp, 'anexos'), anexosAtuais)
      await fsp.copyFile(path.join(tmp, arqDados), path.join(pasta, arqDados))
    } catch (e) {
      // Volta como estava
      await fsp.rm(anexosAtuais, { recursive: true, force: true })
      if (fs.existsSync(anexosVelhos)) await fsp.rename(anexosVelhos, anexosAtuais)
      throw e
    }
    await fsp.rm(anexosVelhos, { recursive: true, force: true })
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true })
  }
}
