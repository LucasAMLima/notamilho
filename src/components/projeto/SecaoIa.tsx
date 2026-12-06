import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheck, CircleX, Clapperboard, KeyRound, RefreshCw, Terminal, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { noPrograma, ponte, type ModoIa } from '@/lib/armazenamento'
import { Botao, Campo, Entrada, cx } from '@/components/ui'

const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const msg = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado.')

function Comando({ children }: { children: string }) {
  return (
    <span className="mt-1 flex items-center gap-2">
      <code className="flex-1 rounded bg-[#10181b] px-3 py-2 font-mono text-[13px] text-[#d7e3e6]">{children}</code>
      <Botao tamanho="sm" variante="secundario" onClick={() => navigator.clipboard.writeText(children).then(() => toast.success('Comando copiado.'), () => toast.error('Não consegui copiar.'))}>Copiar</Botao>
    </span>
  )
}

/** Configuração da IA: plano Claude pelo Claude Code (padrão) ou chave de API. */
export function SecaoIa() {
  const qc = useQueryClient()
  const modo = useQuery({ queryKey: ['ia-modo'], queryFn: () => ponte.iaModo() })
  const mudarModo = useMutation({
    mutationFn: (m: ModoIa) => ponte.iaDefinirModo(m),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['ia-modo'] }); qc.invalidateQueries({ queryKey: ['ia-disponivel'] }) },
    onError: (e) => toast.error(msg(e)),
  })
  const atual = modo.data ?? 'claude-code'

  return (
    <div className="grid gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-cinza-800">Como usar a IA</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {([
            ['claude-code', 'Plano Claude (Claude Code)', 'Usa o seu plano Pro ou Max, sem custo extra. Gasta o limite de uso do plano.'],
            ['api', 'Chave de API', 'Cobrado por uso na sua conta da Anthropic (console.anthropic.com).'],
          ] as const).map(([k, t, d]) => (
            <label key={k} className={cx('flex cursor-pointer items-start gap-2.5 rounded-md border p-3', atual === k ? 'border-petroleo-700 bg-petroleo-50 ring-1 ring-petroleo-700' : 'border-cinza-300 hover:border-cinza-400')}>
              <input type="radio" name="modo-ia" checked={atual === k} disabled={!noPrograma || mudarModo.isPending} onChange={() => mudarModo.mutate(k)} className="mt-1 size-4 accent-petroleo-700" />
              <span><span className="block font-semibold">{t}</span><span className="text-[13px] text-cinza-600">{d}</span></span>
            </label>
          ))}
        </div>
      </fieldset>
      {atual === 'claude-code' ? <PainelClaudeCode /> : <PainelChave />}
      <PainelGemini />
      <ul className="list-disc space-y-1 pl-5 text-[13px] text-cinza-600">
        <li>A IA corrige uma parte de cada vez, com a rubrica da parte: o Claude corrige o PDF e a apresentação; o Gemini corrige o vídeo.</li>
        <li>Vão para a Anthropic só a rubrica e aquela parte do projeto: o PDF, ou o texto dos slides. Para o Google vão só a rubrica e o vídeo (o arquivo é apagado de lá ao terminar). O programa não manda o nome do estudante à parte, mas ele pode aparecer dentro dos arquivos ou no vídeo.</li>
        <li>A IA só sugere: a nota vale depois que você confere e salva.</li>
      </ul>
    </div>
  )
}

function PainelClaudeCode() {
  const s = useQuery({ queryKey: ['claude-code'], queryFn: () => ponte.iaSituacaoClaudeCode(), enabled: noPrograma, staleTime: 0 })
  const d = s.data
  const Linha = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
    <li className="flex items-start gap-2">{ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-sucesso-700" aria-hidden /> : <CircleX className="mt-0.5 size-4 shrink-0 text-erro-700" aria-hidden />}<span>{children}</span></li>
  )
  return (
    <div className="grid gap-3 rounded-md border border-cinza-200 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 font-semibold"><Terminal className="size-4" aria-hidden />Claude Code neste computador</p>
        <Botao tamanho="sm" variante="secundario" carregando={s.isFetching} onClick={() => s.refetch()}><RefreshCw className="size-4" aria-hidden />Verificar de novo</Botao>
      </div>
      {!noPrograma ? <p className="text-[14px] text-cinza-600">Disponível só no programa instalado.</p> : !d ? <p className="text-[14px] text-cinza-600">Verificando…</p> : (
        <ul className="grid gap-1.5 text-[14px]" data-testid="situacao-claude-code">
          <Linha ok={d.instalado}>{d.instalado ? `Instalado${d.versao ? ` (versão ${d.versao})` : ''}` : 'Não encontrado'}</Linha>
          {d.instalado && <Linha ok={d.logado}>{d.logado ? 'Conectado à sua conta Claude' : 'Não conectado à sua conta'}</Linha>}
        </ul>
      )}
      {d && !d.instalado && (
        <ol className="list-decimal space-y-2 pl-5 text-[14px]">
          <li>Abra o <strong>PowerShell</strong> (menu Iniciar → digite PowerShell) e rode:<Comando>irm https://claude.ai/install.ps1 | iex</Comando></li>
          <li>Depois, conecte à sua conta Claude (abre o navegador para entrar):<Comando>claude auth login</Comando></li>
          <li>Feche e abra o PowerShell de novo se pedir, e clique em <strong>Verificar de novo</strong> aqui.</li>
        </ol>
      )}
      {d && d.instalado && !d.logado && (
        <p className="text-[14px]">No PowerShell, rode o comando abaixo e entre com a conta do seu plano Pro ou Max. Depois clique em <strong>Verificar de novo</strong>.<Comando>claude auth login</Comando></p>
      )}
      {d?.instalado && d.logado && (
        <p className="text-[14px] text-cinza-700">Pronto. Na correção, clique em <strong>Avaliar PDF com IA</strong> ou <strong>Avaliar PPT com IA</strong>: o andamento aparece num painel na tela, e a nota sugerida entra nos critérios.</p>
      )}
    </div>
  )
}

function PainelChave() {
  const qc = useQueryClient()
  const temChave = useQuery({ queryKey: ['ia-chave'], queryFn: () => ponte.iaTemChave() })
  const [chave, setChave] = useState('')
  const salvarChave = useMutation({
    mutationFn: (c: string) => ponte.iaSalvarChave(c),
    onSuccess: (tem) => { setChave(''); qc.invalidateQueries({ queryKey: ['ia-chave'] }); qc.invalidateQueries({ queryKey: ['ia-disponivel'] }); toast.success(tem ? 'Chave salva neste computador.' : 'Chave removida.') },
    onError: (e) => toast.error(msg(e)),
  })
  const testar = useMutation({
    mutationFn: () => ponte.iaTestar(),
    onSuccess: () => toast.success('A IA respondeu. Está tudo certo com a chave.'),
    onError: (e) => toast.error(msg(e)),
  })
  return (
    <div className="grid gap-3 rounded-md border border-cinza-200 p-4">
      <p className="text-[14px]">Situação: {temChave.data ? <strong className="text-sucesso-700">chave cadastrada</strong> : <strong>sem chave</strong>}</p>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); salvarChave.mutate(chave) }}>
        <Campo rotulo={temChave.data ? 'Trocar a chave' : 'Chave de API da Anthropic'} dica="Começa com sk-ant-. Crie em console.anthropic.com → API Keys. Fica cifrada neste computador." className="min-w-64 flex-1">
          {(p) => <Entrada {...p} type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} placeholder="sk-ant-…" />}
        </Campo>
        <Botao type="submit" disabled={!chave.trim() || !noPrograma} carregando={salvarChave.isPending}><KeyRound className="size-4" aria-hidden />Salvar chave</Botao>
      </form>
      {temChave.data && (
        <div className="flex flex-wrap gap-2">
          <Botao variante="secundario" carregando={testar.isPending} onClick={() => testar.mutate()}>Testar chave</Botao>
          <Botao variante="fantasma" onClick={() => salvarChave.mutate('')}><Trash2 className="size-4" aria-hidden />Remover chave</Botao>
        </div>
      )}
    </div>
  )
}

/** Vídeo: Gemini (Google), que assiste ao vídeo inteiro. Várias chaves próprias, separadas da Anthropic. */
function PainelGemini() {
  const qc = useQueryClient()
  const chaves = useQuery({ queryKey: ['ia-chaves-gemini'], queryFn: () => ponte.iaChavesGemini() })
  const lista = chaves.data ?? []
  const modelo = useQuery({ queryKey: ['ia-modelo-gemini'], queryFn: () => ponte.iaModeloGemini() })
  const [apelido, setApelido] = useState('')
  const [chave, setChave] = useState('')
  const [novoModelo, setNovoModelo] = useState<string | null>(null)
  const atualizar = (l: Awaited<ReturnType<typeof ponte.iaChavesGemini>>) => qc.setQueryData(['ia-chaves-gemini'], l)
  const adicionar = useMutation({
    mutationFn: () => ponte.iaAdicionarChaveGemini(apelido, chave),
    onSuccess: (l) => { setChave(''); setApelido(''); atualizar(l); toast.success('Chave do Gemini salva neste computador.') },
    onError: (e) => toast.error(msg(e)),
  })
  const remover = useMutation({
    mutationFn: (id: string) => ponte.iaRemoverChaveGemini(id),
    onSuccess: (l) => { atualizar(l); toast.success('Chave do Gemini removida.') },
    onError: (e) => toast.error(msg(e)),
  })
  const salvarModelo = useMutation({
    mutationFn: (m: string) => ponte.iaDefinirModeloGemini(m),
    onSuccess: (m) => { setNovoModelo(null); qc.setQueryData(['ia-modelo-gemini'], m); toast.success(`Modelo do vídeo: ${m}.`) },
    onError: (e) => toast.error(msg(e)),
  })
  const testar = useMutation({
    mutationFn: (id: string) => ponte.iaTestarGemini(id),
    onSuccess: (r) => toast.success(`O Gemini respondeu (${r.modelo}). Está tudo certo com a chave.`),
    onError: (e) => toast.error(msg(e)),
  })
  const valorModelo = novoModelo ?? modelo.data ?? ''
  return (
    <div className="grid gap-3 rounded-md border border-cinza-200 p-4" data-testid="painel-gemini">
      <p className="flex items-center gap-2 font-semibold"><Clapperboard className="size-4" aria-hidden />Vídeo: Gemini (Google)</p>
      <p className="text-[14px] text-cinza-700">
        O Gemini assiste ao vídeo inteiro (imagem e fala) e sugere a nota de cada critério, com os momentos do vídeo que usou como evidência.
        Aceita vídeo no computador (.mp4, .mov, .webm, .avi, .wmv, até 2 GB) ou link do YouTube público ou não listado. Links do Google Drive não funcionam: baixe o vídeo.
        A chave tem uma faixa gratuita com limite diário; acima dela, cobra por uso (poucos centavos de dólar por vídeo de alguns minutos; veja os preços em ai.google.dev/pricing).
      </p>

      <div data-testid="chaves-gemini">
        <p className="mb-1.5 text-sm font-medium text-cinza-800">Chaves cadastradas{lista.length ? ` (${lista.length})` : ''}</p>
        {!lista.length ? <p className="text-[14px]"><strong>Nenhuma chave</strong> cadastrada.</p> : (
          <ol className="grid gap-2">
            {lista.map((k, i) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-cinza-200 px-3 py-2 text-[14px]">
                <span><span className="num mr-2 text-cinza-600">{i + 1}.</span><strong>{k.apelido}</strong> <span className="text-cinza-600">· cadastrada em {dataHora(k.em)}</span></span>
                <span className="flex gap-1">
                  <Botao tamanho="sm" variante="secundario" carregando={testar.isPending && testar.variables === k.id} onClick={() => testar.mutate(k.id)} aria-label={`Testar a chave ${k.apelido}`}>Testar</Botao>
                  <Botao tamanho="sm" variante="fantasma" carregando={remover.isPending && remover.variables === k.id} onClick={() => remover.mutate(k.id)} aria-label={`Remover a chave ${k.apelido}`}><Trash2 className="size-4" aria-hidden />Remover</Botao>
                </span>
              </li>
            ))}
          </ol>
        )}
        {lista.length > 1 && <p className="mt-1.5 text-[13px] text-cinza-600">Na correção, o programa usa a 1ª chave; se ela estiver sobrecarregada, sem cota ou for recusada, passa para a próxima, na ordem da lista.</p>}
      </div>

      <form className="grid gap-3 sm:grid-cols-[minmax(0,0.6fr)_minmax(0,1fr)_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); adicionar.mutate() }}>
        <Campo rotulo="Apelido" dica="Para você saber qual é qual.">
          {(p) => <Entrada {...p} maxLength={40} value={apelido} onChange={(e) => setApelido(e.target.value)} placeholder="Conta da escola" />}
        </Campo>
        <Campo rotulo={lista.length ? 'Outra chave de API do Gemini' : 'Chave de API do Gemini'} dica="Crie em aistudio.google.com → Get API key. Depois de salva, fica cifrada neste computador e não pode ser vista nem copiada: só removida.">
          {(p) => <Entrada {...p} type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} onCopy={(e) => e.preventDefault()} onCut={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()} placeholder="AIza…" />}
        </Campo>
        <Botao type="submit" disabled={!chave.trim() || !apelido.trim() || !noPrograma} carregando={adicionar.isPending}><KeyRound className="size-4" aria-hidden />Adicionar chave</Botao>
      </form>
      <p className="rounded-md bg-aviso-50 px-3 py-2 text-[13px] text-aviso-700">
        O limite gratuito do Gemini é por <strong>projeto do Google</strong>, não por chave. Várias chaves do mesmo projeto dividem o mesmo limite: para somar limites, crie cada chave num projeto diferente no AI Studio. A sobrecarga dos servidores do Google (erro 503) afeta todas as chaves igual; nesse caso o programa espera e tenta de novo sozinho.
      </p>

      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); salvarModelo.mutate(valorModelo) }}>
        <Campo rotulo="Modelo do Gemini" dica="Deixe em branco para usar o padrão. Troque só se o Google lançar um modelo novo." className="min-w-64 flex-1">
          {(p) => <Entrada {...p} spellCheck={false} value={valorModelo} onChange={(e) => setNovoModelo(e.target.value)} placeholder="gemini-3.8-flash" />}
        </Campo>
        <Botao type="submit" variante="secundario" disabled={!noPrograma || novoModelo === null} carregando={salvarModelo.isPending}>Salvar modelo</Botao>
      </form>
    </div>
  )
}
