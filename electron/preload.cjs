/** Ponte entre o app e o processo principal: só estas funções ficam visíveis em window.notamilho. */
const { contextBridge, ipcRenderer, webUtils } = require('electron')

const chamar = async (canal, ...args) => {
  try { return await ipcRenderer.invoke(canal, ...args) } catch (e) {
    // O Electron prefixa a mensagem com "Error invoking remote method ...: Error: "
    throw new Error(String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
  }
}

contextBridge.exposeInMainWorld('notamilho', {
  pastaAtual: () => chamar('pasta:atual'),
  escolherPasta: () => chamar('pasta:escolher'),
  abrirPasta: () => chamar('pasta:abrir'),
  lerDados: () => chamar('dados:ler'),
  gravarDados: (json) => chamar('dados:gravar', json),
  /** Caminho no disco de um arquivo escolhido no app (para copiar sem passar o conteúdo pela janela). */
  caminhoDoArquivo: (arquivo) => webUtils.getPathForFile(arquivo),
  copiarAnexo: (projetoId, tipo, origem) => chamar('anexo:copiar', projetoId, tipo, origem),
  excluirAnexo: (projetoId, tipo) => chamar('anexo:excluir', projetoId, tipo),
  excluirAnexosDoProjeto: (projetoId) => chamar('anexo:excluirProjeto', projetoId),
  abrirAnexo: (projetoId, tipo) => chamar('anexo:abrir', projetoId, tipo),
  mostrarAnexo: (projetoId, tipo) => chamar('anexo:mostrar', projetoId, tipo),
  abrirVideo: (caminho) => chamar('video:abrir', caminho),
  exportarBackup: () => chamar('backup:exportar'),
  restaurarBackup: () => chamar('backup:restaurar'),
  iaTemChave: () => chamar('ia:temChave'),
  iaSalvarChave: (chave) => chamar('ia:salvarChave', chave),
  iaTestar: () => chamar('ia:testar'),
  iaAvaliar: (pedido) => chamar('ia:avaliar', pedido),
  iaImportarRubrica: (pedido) => chamar('ia:importarRubrica', pedido),
  versao: () => chamar('app:versao'),
})
