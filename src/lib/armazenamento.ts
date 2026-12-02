/**
 * Onde os dados ficam gravados.
 *
 * No programa (Electron), tudo vai para a pasta escolhida pelo usuário, pelo
 * processo principal (`window.notamilho`, ver electron/preload.cjs).
 * Rodando no navegador (npm run dev), cai num modo de teste que usa o localStorage.
 */
export type ModoIa = 'claude-code' | 'api'
export interface SituacaoClaudeCode { instalado: boolean; logado: boolean; versao: string | null; caminho: string | null; metodo: string | null; erro?: string }
export interface LinhaProgresso { tipo: 'info' | 'texto' | 'pensando' | 'ferramenta' | 'aviso' | 'ok'; texto: string }

export interface PonteNotamilho {
  pastaAtual(): Promise<string | null>
  escolherPasta(): Promise<{ pasta: string; acao: 'abriu' | 'nova' | 'copiou' } | null>
  abrirPasta(): Promise<void>
  lerDados(): Promise<string | null>
  gravarDados(json: string): Promise<void>
  /** Caminho no disco de um arquivo escolhido na janela (vazio no navegador). */
  caminhoDoArquivo(arquivo: File): string
  copiarAnexo(projetoId: string, parte: 'pdf' | 'ppt', origem: string): Promise<{ nome: string; ext: string; tamanho: number }>
  excluirAnexo(projetoId: string, parte: 'pdf' | 'ppt'): Promise<void>
  excluirAnexosDoProjeto(projetoId: string): Promise<void>
  abrirAnexo(projetoId: string, parte: 'pdf' | 'ppt'): Promise<void>
  mostrarAnexo(projetoId: string, parte: 'pdf' | 'ppt'): Promise<void>
  abrirVideo(caminho: string): Promise<void>
  exportarBackup(): Promise<string | null>
  restaurarBackup(): Promise<boolean>
  iaTemChave(): Promise<boolean>
  iaModo(): Promise<ModoIa>
  iaDefinirModo(modo: ModoIa): Promise<ModoIa>
  iaSituacaoClaudeCode(): Promise<SituacaoClaudeCode>
  iaCancelar(): Promise<void>
  aoProgressoIa(fn: (linha: LinhaProgresso) => void): () => void
  iaSalvarChave(chave: string): Promise<boolean>
  iaTestar(): Promise<boolean>
  iaAvaliar(pedido: unknown): Promise<{ dados: unknown; modelo: string }>
  iaImportarRubrica(pedido: { texto?: string; pdfBase64?: string; nomeArquivo?: string }): Promise<{ dados: unknown; modelo: string }>
  versao(): Promise<string>
}

declare global {
  interface Window { notamilho?: PonteNotamilho }
}

export const noPrograma = typeof window !== 'undefined' && !!window.notamilho

const CHAVE_TESTE = 'notamilho:dados-teste'
const semPrograma = () => Promise.reject(new Error('Disponível só no programa instalado.'))

/** Modo de teste no navegador: mesma interface, gravando no localStorage. */
const ponteNavegador: PonteNotamilho = {
  pastaAtual: async () => '(navegador: modo de teste)',
  escolherPasta: async () => ({ pasta: '(navegador: modo de teste)', acao: 'abriu' }),
  abrirPasta: semPrograma,
  lerDados: async () => { try { return localStorage.getItem(CHAVE_TESTE) } catch { return null } },
  gravarDados: async (json) => { try { localStorage.setItem(CHAVE_TESTE, json) } catch { /* cota cheia */ } },
  caminhoDoArquivo: () => '',
  copiarAnexo: semPrograma,
  excluirAnexo: async () => {},
  excluirAnexosDoProjeto: async () => {},
  abrirAnexo: semPrograma,
  mostrarAnexo: semPrograma,
  abrirVideo: semPrograma,
  exportarBackup: semPrograma,
  restaurarBackup: semPrograma,
  iaTemChave: async () => false,
  iaModo: async () => 'claude-code',
  iaDefinirModo: async (m) => m,
  iaSituacaoClaudeCode: async () => ({ instalado: false, logado: false, versao: null, caminho: null, metodo: null }),
  iaCancelar: async () => {},
  aoProgressoIa: () => () => {},
  iaSalvarChave: semPrograma,
  iaTestar: semPrograma,
  iaAvaliar: semPrograma,
  iaImportarRubrica: semPrograma,
  versao: async () => 'navegador',
}

export const ponte: PonteNotamilho = (typeof window !== 'undefined' && window.notamilho) || ponteNavegador
