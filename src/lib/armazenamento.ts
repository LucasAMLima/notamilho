/**
 * Onde os dados ficam gravados.
 *
 * No programa (Electron), tudo vai para a pasta escolhida pelo usuário, pelo
 * processo principal (`window.ideathon`, ver electron/preload.cjs).
 * Rodando no navegador (npm run dev), cai num modo de teste que usa o localStorage.
 */
export type ModoIa = 'claude-code' | 'api'
/** Uma chave do Gemini como o app a vê: nunca a chave em si. */
export interface ChaveGeminiPublica { id: string; apelido: string; em: string }
export interface SituacaoClaudeCode { instalado: boolean; logado: boolean; versao: string | null; caminho: string | null; metodo: string | null; erro?: string }
export interface LinhaProgresso { tipo: 'info' | 'texto' | 'pensando' | 'ferramenta' | 'aviso' | 'ok'; texto: string }

/** Um arquivo encontrado numa subpasta de "Adicionar pasta de projetos". */
export interface ArquivoNaPasta { nome: string; caminho: string; tamanho: number }
/** Uma subpasta (um projeto), com os arquivos separados pela extensão. */
export interface SubpastaProjeto { nome: string; pdf: ArquivoNaPasta[]; ppt: ArquivoNaPasta[]; pptAntigo: ArquivoNaPasta[]; video: ArquivoNaPasta[]; outros: number }
export interface LeituraPastaProjetos { pasta: string; nomePasta: string; projetos: SubpastaProjeto[]; arquivosSoltos: number }

export interface PonteIdeathon {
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
  /** Abre o seletor de pasta e lista as subpastas (projetos) com os arquivos de cada uma; null se cancelar. */
  lerPastaDeProjetos(): Promise<LeituraPastaProjetos | null>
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
  /** Ordem sugerida para projetos empatados, a partir dos relatórios já feitos (só texto). */
  iaDesempatar(pedido: unknown): Promise<{ dados: unknown; modelo: string }>
  /** Vídeo: Gemini (Google), com chave própria. */
  /** Chaves do Gemini (apelido e data). A chave nunca volta para a janela. */
  iaChavesGemini(): Promise<ChaveGeminiPublica[]>
  iaAdicionarChaveGemini(apelido: string, chave: string): Promise<ChaveGeminiPublica[]>
  iaRemoverChaveGemini(id: string): Promise<ChaveGeminiPublica[]>
  iaModeloGemini(): Promise<string>
  iaDefinirModeloGemini(modelo: string): Promise<string>
  iaTestarGemini(id: string): Promise<{ ok: boolean; modelo: string }>
  iaAvaliarVideo(pedido: unknown): Promise<{ dados: unknown; modelo: string }>
  /** Gera o PDF do relatório (HTML pronto) e pergunta onde salvar; null se cancelar. */
  gerarRelatorioPdf(html: string, nomeSugerido: string): Promise<string | null>
  versao(): Promise<string>
}

declare global {
  interface Window { ideathon?: PonteIdeathon }
}

export const noPrograma = typeof window !== 'undefined' && !!window.ideathon

const CHAVE_TESTE = 'ideathon:dados-teste'
const semPrograma = () => Promise.reject(new Error('Disponível só no programa instalado.'))

/** Modo de teste no navegador: mesma interface, gravando no localStorage. */
const ponteNavegador: PonteIdeathon = {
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
  lerPastaDeProjetos: semPrograma,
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
  iaDesempatar: semPrograma,
  iaChavesGemini: async () => [],
  iaAdicionarChaveGemini: semPrograma,
  iaRemoverChaveGemini: semPrograma,
  iaModeloGemini: async () => 'gemini-3.8-flash',
  iaDefinirModeloGemini: semPrograma,
  iaTestarGemini: semPrograma,
  iaAvaliarVideo: semPrograma,
  // No navegador (modo de teste) abre o relatório numa aba; Ctrl+P → "Salvar como PDF".
  gerarRelatorioPdf: async (html) => {
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return null
  },
  versao: async () => 'navegador',
}

export const ponte: PonteIdeathon = (typeof window !== 'undefined' && window.ideathon) || ponteNavegador
