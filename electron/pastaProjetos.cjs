/**
 * "Adicionar pasta de projetos": lê uma pasta que tem uma subpasta por projeto.
 *
 *   <pasta escolhida>/
 *     Horta inteligente/      → projeto "Horta inteligente"
 *       trabalho.pdf
 *       video.mp4
 *     Água limpa/             → projeto "Água limpa"
 *       apresentacao.pptx
 *       video.mov
 *
 * Só lê os nomes e tamanhos dos arquivos (nada é aberto nem copiado aqui).
 * Cada arquivo é classificado como PDF, apresentação ou vídeo pela extensão.
 * A cópia acontece depois, pelo mesmo caminho do cadastro normal (anexos.cjs).
 */
const fsp = require('node:fs/promises')
const path = require('node:path')

const EXT_PDF = ['pdf']
const EXT_PPT = ['pptx', 'odp']
const EXT_PPT_ANTIGO = ['ppt']
const EXT_VIDEO = ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi', 'wmv']
const MAX_SUBPASTAS = 1000
const MAX_ARQUIVOS = 200
// Arquivos do sistema ou temporários do Office que não fazem parte do projeto.
const IGNORAR = /^(\.|~\$|thumbs\.db$|desktop\.ini$)/i

const tipoDoArquivo = (nome) => {
  const ext = path.extname(nome).slice(1).toLowerCase()
  if (EXT_PDF.includes(ext)) return 'pdf'
  if (EXT_PPT.includes(ext)) return 'ppt'
  if (EXT_PPT_ANTIGO.includes(ext)) return 'pptAntigo'
  if (EXT_VIDEO.includes(ext)) return 'video'
  return null
}

/** Arquivos de uma subpasta de projeto, separados por tipo (só o primeiro nível). */
async function lerSubpasta(dir) {
  const r = { pdf: [], ppt: [], pptAntigo: [], video: [], outros: 0 }
  const itens = await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const it of itens.slice(0, MAX_ARQUIVOS)) {
    if (!it.isFile() || IGNORAR.test(it.name)) continue
    const tipo = tipoDoArquivo(it.name)
    if (!tipo) { r.outros++; continue }
    const caminho = path.join(dir, it.name)
    const st = await fsp.stat(caminho).catch(() => null)
    if (!st?.isFile() || st.size === 0) { r.outros++; continue }
    r[tipo].push({ nome: it.name, caminho, tamanho: st.size })
  }
  return r
}

/** Lista as subpastas (projetos) da pasta escolhida, com os arquivos de cada uma. */
exports.ler = async (pasta) => {
  const itens = await fsp.readdir(pasta, { withFileTypes: true })
  const subpastas = itens.filter((it) => it.isDirectory() && !IGNORAR.test(it.name))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true }))
  if (subpastas.length > MAX_SUBPASTAS) throw new Error(`A pasta tem mais de ${MAX_SUBPASTAS} subpastas. Divida em partes menores.`)
  const projetos = []
  for (const s of subpastas) projetos.push({ nome: s.name, ...(await lerSubpasta(path.join(pasta, s.name))) })
  const arquivosSoltos = itens.filter((it) => it.isFile() && tipoDoArquivo(it.name)).length
  return { pasta, nomePasta: path.basename(pasta), projetos, arquivosSoltos }
}
