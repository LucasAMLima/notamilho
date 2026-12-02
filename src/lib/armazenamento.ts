/**
 * Onde os dados ficam gravados.
 *
 * No programa (Electron), tudo vai para a pasta escolhida pelo usuário, pelo
 * processo principal (`window.notamilho`, ver electron/preload.cjs).
 * Rodando no navegador (npm run dev), cai num modo de teste que usa o localStorage.
 */
export interface PonteNotamilho {
  pastaAtual(): Promise<string | null>
  escolherPasta(): Promise<{ pasta: string; acao: 'abriu' | 'nova' | 'copiou' } | null>
  abrirPasta(): Promise<void>
  lerDados(): Promise<string | null>
  gravarDados(json: string): Promise<void>
  gravarSb3(id: string, bytes: Uint8Array): Promise<void>
  lerSb3(id: string): Promise<Uint8Array | null>
  excluirSb3(id: string): Promise<void>
  mostrarSb3(id: string): Promise<void>
  exportarBackup(): Promise<string | null>
  restaurarBackup(): Promise<boolean>
  iaTemChave(): Promise<boolean>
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
const sb3Teste = new Map<string, Uint8Array>()
const semPrograma = () => Promise.reject(new Error('Disponível só no programa instalado.'))

/** Modo de teste no navegador: mesma interface, gravando no localStorage. */
const ponteNavegador: PonteNotamilho = {
  pastaAtual: async () => '(navegador: modo de teste)',
  escolherPasta: async () => ({ pasta: '(navegador: modo de teste)', acao: 'abriu' }),
  abrirPasta: semPrograma,
  lerDados: async () => { try { return localStorage.getItem(CHAVE_TESTE) } catch { return null } },
  gravarDados: async (json) => { try { localStorage.setItem(CHAVE_TESTE, json) } catch { /* cota cheia */ } },
  gravarSb3: async (id, bytes) => { sb3Teste.set(id, bytes) },
  lerSb3: async (id) => sb3Teste.get(id) ?? null,
  excluirSb3: async (id) => { sb3Teste.delete(id) },
  mostrarSb3: semPrograma,
  exportarBackup: semPrograma,
  restaurarBackup: semPrograma,
  iaTemChave: async () => false,
  iaSalvarChave: semPrograma,
  iaTestar: semPrograma,
  iaAvaliar: semPrograma,
  iaImportarRubrica: semPrograma,
  versao: async () => 'navegador',
}

export const ponte: PonteNotamilho = (typeof window !== 'undefined' && window.notamilho) || ponteNavegador
