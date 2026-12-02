/** Ponte entre o app e o processo principal: só estas funções ficam visíveis em window.notamilho. */
const { contextBridge, ipcRenderer } = require('electron')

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
  gravarSb3: (id, bytes) => chamar('sb3:gravar', id, bytes),
  lerSb3: (id) => chamar('sb3:ler', id),
  excluirSb3: (id) => chamar('sb3:excluir', id),
  mostrarSb3: (id) => chamar('sb3:mostrar', id),
  exportarBackup: () => chamar('backup:exportar'),
  restaurarBackup: () => chamar('backup:restaurar'),
  iaTemChave: () => chamar('ia:temChave'),
  iaSalvarChave: (chave) => chamar('ia:salvarChave', chave),
  iaTestar: () => chamar('ia:testar'),
  iaAvaliar: (pedido) => chamar('ia:avaliar', pedido),
  iaImportarRubrica: (pedido) => chamar('ia:importarRubrica', pedido),
  versao: () => chamar('app:versao'),
})
