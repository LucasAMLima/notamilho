/** Ponte entre o app e o processo principal: só estas funções ficam visíveis em window.ideathon. */
const { contextBridge, ipcRenderer, webUtils } = require('electron')

const chamar = async (canal, ...args) => {
  try { return await ipcRenderer.invoke(canal, ...args) } catch (e) {
    // O Electron prefixa a mensagem com "Error invoking remote method ...: Error: "
    throw new Error(String(e?.message ?? e).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
  }
}

contextBridge.exposeInMainWorld('ideathon', {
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
  lerPastaDeProjetos: () => chamar('projetos:lerPasta'),
  abrirVideo: (caminho) => chamar('video:abrir', caminho),
  exportarBackup: () => chamar('backup:exportar'),
  restaurarBackup: () => chamar('backup:restaurar'),
  iaTemChave: () => chamar('ia:temChave'),
  iaModo: () => chamar('ia:modo'),
  iaDefinirModo: (modo) => chamar('ia:definirModo', modo),
  iaSituacaoClaudeCode: () => chamar('ia:situacaoClaudeCode'),
  iaCancelar: () => chamar('ia:cancelar'),
  /** Recebe as linhas de andamento do Claude Code; devolve a função que para de ouvir. */
  aoProgressoIa: (fn) => {
    const ouvinte = (_e, linha) => fn(linha)
    ipcRenderer.on('ia:progresso', ouvinte)
    return () => ipcRenderer.removeListener('ia:progresso', ouvinte)
  },
  iaSalvarChave: (chave) => chamar('ia:salvarChave', chave),
  iaTestar: () => chamar('ia:testar'),
  iaAvaliar: (pedido) => chamar('ia:avaliar', pedido),
  iaImportarRubrica: (pedido) => chamar('ia:importarRubrica', pedido),
  iaDesempatar: (pedido) => chamar('ia:desempatar', pedido),
  /** Chaves do Gemini: só apelido, data e id. A chave em si nunca sai do processo principal. */
  iaChavesGemini: () => chamar('ia:chavesGemini'),
  iaAdicionarChaveGemini: (apelido, chave) => chamar('ia:adicionarChaveGemini', apelido, chave),
  iaRemoverChaveGemini: (id) => chamar('ia:removerChaveGemini', id),
  iaModeloGemini: () => chamar('ia:modeloGemini'),
  iaDefinirModeloGemini: (modelo) => chamar('ia:definirModeloGemini', modelo),
  iaTestarGemini: (id) => chamar('ia:testarGemini', id),
  iaAvaliarVideo: (pedido) => chamar('ia:avaliarVideo', pedido),
  /** Gera o PDF do relatório de avaliações e pergunta onde salvar; devolve o caminho (ou null se cancelar). */
  gerarRelatorioPdf: (html, nomeSugerido) => chamar('relatorio:pdf', html, nomeSugerido),
  versao: () => chamar('app:versao'),
})
