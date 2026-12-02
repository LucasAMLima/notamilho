/**
 * Anexos do projeto (PDF e apresentação), copiados para a pasta de dados:
 *   anexos/<id do projeto>/<tipo>.<extensão>
 * A cópia é feita aqui, no disco, sem passar o conteúdo pela janela do app.
 * O vídeo não é copiado: o projeto guarda só o caminho do arquivo ou um link (ver main.cjs, video:abrir).
 */
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')

const PASTA = 'anexos'
const ID_OK = /^[A-Za-z0-9_-]{1,64}$/
const TIPOS = {
  pdf: { exts: ['pdf'], max: 200 * 1024 * 1024, nome: 'PDF' },
  ppt: { exts: ['pptx', 'pdf', 'odp'], max: 300 * 1024 * 1024, nome: 'apresentação' },
}

function pastaDoProjeto(base, projetoId) {
  if (!ID_OK.test(String(projetoId))) throw new Error('Identificador inválido.')
  return path.join(base, PASTA, projetoId)
}
function conferirTipo(tipo) {
  if (!Object.hasOwn(TIPOS, tipo)) throw new Error('Tipo de anexo inválido.')
  return TIPOS[tipo]
}

/** Arquivo atual de um tipo (qualquer extensão aceita), ou null. */
function localizar(base, projetoId, tipo) {
  const t = conferirTipo(tipo)
  const dir = pastaDoProjeto(base, projetoId)
  for (const ext of t.exts) {
    const c = path.join(dir, `${tipo}.${ext}`)
    if (fs.existsSync(c)) return c
  }
  return null
}

exports.PASTA = PASTA
exports.localizar = localizar

exports.copiar = async (base, projetoId, tipo, origem) => {
  const t = conferirTipo(tipo)
  if (typeof origem !== 'string' || !path.isAbsolute(origem)) throw new Error('Arquivo inválido.')
  const ext = path.extname(origem).slice(1).toLowerCase()
  if (tipo === 'ppt' && ext === 'ppt') throw new Error('Arquivos .ppt antigos não são aceitos. No PowerPoint, salve como .pptx ou PDF.')
  if (!t.exts.includes(ext)) throw new Error(`Formato não aceito para ${t.nome}. Use ${t.exts.map((e) => `.${e}`).join(', ')}.`)
  const st = await fsp.stat(origem)
  if (!st.isFile()) throw new Error('Arquivo inválido.')
  if (st.size > t.max) throw new Error(`O arquivo de ${t.nome} passa do limite de ${Math.round(t.max / 1024 / 1024)} MB.`)
  if (st.size === 0) throw new Error('O arquivo está vazio.')
  const dir = pastaDoProjeto(base, projetoId)
  await fsp.mkdir(dir, { recursive: true })
  const destino = path.join(dir, `${tipo}.${ext}`)
  const tmp = `${destino}.${process.pid}.tmp`
  await fsp.copyFile(origem, tmp)
  // Troca de formato (ex.: .pptx → .pdf): remove a versão antiga do mesmo tipo
  for (const e of t.exts) if (e !== ext) await fsp.rm(path.join(dir, `${tipo}.${e}`), { force: true })
  await fsp.rename(tmp, destino)
  return { nome: path.basename(origem).slice(0, 200), ext, tamanho: st.size }
}

exports.excluir = async (base, projetoId, tipo) => {
  const c = localizar(base, projetoId, tipo)
  if (c) await fsp.rm(c, { force: true })
}
exports.excluirProjeto = async (base, projetoId) => {
  await fsp.rm(pastaDoProjeto(base, projetoId), { recursive: true, force: true })
}
