/** Cópia de segurança em .zip: o arquivo de dados + os .sb3. */
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const { zipSync, unzipSync } = require('fflate')

const SB3 = /^[A-Za-z0-9_-]{1,64}\.sb3$/

exports.exportar = async (pasta, arqDados, pastaSb3, destino) => {
  const arquivos = { [arqDados]: new Uint8Array(await fsp.readFile(path.join(pasta, arqDados))) }
  for (const f of await fsp.readdir(path.join(pasta, pastaSb3)).catch(() => [])) {
    if (SB3.test(f)) arquivos[`${pastaSb3}/${f}`] = [new Uint8Array(await fsp.readFile(path.join(pasta, pastaSb3, f))), { level: 0 }]
  }
  await fsp.writeFile(destino, zipSync(arquivos, { level: 6 }))
}

/** Restaura sobre a pasta atual. Antes, guarda o estado atual numa cópia automática dentro da pasta. */
exports.restaurar = async (origem, pasta, arqDados, pastaSb3) => {
  const stat = await fsp.stat(origem)
  if (stat.size > 2 * 1024 * 1024 * 1024) throw new Error('Arquivo grande demais.')
  let conteudo
  try { conteudo = unzipSync(new Uint8Array(await fsp.readFile(origem))) } catch { throw new Error('Este arquivo não é uma cópia de segurança válida.') }
  const dados = conteudo[arqDados]
  if (!dados) throw new Error('Este .zip não é uma cópia de segurança do Notamilho.')
  const json = JSON.parse(Buffer.from(dados).toString('utf8'))
  if (!json || !Array.isArray(json.projetos) || !Array.isArray(json.rubricas)) throw new Error('A cópia de segurança está incompleta.')
  if (fs.existsSync(path.join(pasta, arqDados))) {
    const carimbo = new Date().toISOString().replace(/[:.]/g, '-')
    await exports.exportar(pasta, arqDados, pastaSb3, path.join(pasta, `antes-de-restaurar-${carimbo}.zip`))
  }
  await fsp.mkdir(path.join(pasta, pastaSb3), { recursive: true })
  for (const [nome, bytes] of Object.entries(conteudo)) {
    const [dir, arq] = nome.split('/')
    if (dir === pastaSb3 && arq && SB3.test(arq)) await fsp.writeFile(path.join(pasta, pastaSb3, arq), bytes)
  }
  await fsp.writeFile(path.join(pasta, arqDados), dados)
}
