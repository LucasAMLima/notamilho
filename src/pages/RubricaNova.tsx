import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { FilePlus2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { ponte } from '@/lib/armazenamento'
import { fmtPontos, maximoDaRubrica } from '@/lib/nota'
import type { Rubrica } from '@/lib/types'
import { ConsoleIa, useProgressoIa } from '@/components/projeto/ConsoleIa'
import { AreaTexto, Botao, Cabecalho, Campo, Cartao, Entrada, cx, useTitulo } from '@/components/ui'

export function RubricaNova() {
  useTitulo('Nova rubrica')
  const navegar = useNavigate()
  const qc = useQueryClient()
  const [modo, setModo] = useState<'ia' | 'vazia'>('ia')
  const [fonte, setFonte] = useState<'arquivo' | 'texto'>('texto')
  const [texto, setTexto] = useState('')
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [nome, setNome] = useState('')
  const [previa, setPrevia] = useState<Rubrica | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const temChave = useQuery({ queryKey: ['ia-disponivel'], queryFn: api.iaDisponivel })
  const modoIa = useQuery({ queryKey: ['ia-modo'], queryFn: () => ponte.iaModo() })

  const extrair = useMutation({
    mutationFn: () => api.importarRubricaComIA(fonte === 'texto' ? { texto } : { arquivo: arquivo! }),
    onSuccess: (r) => { setPrevia(r); setErro(null) },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Falha ao importar.'),
  })
  const progresso = useProgressoIa(extrair.isPending)
  const criar = useMutation({
    mutationFn: (r: Rubrica) => api.salvarRubrica(r),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['rubricas'] }); toast.success('Rubrica criada.'); navegar({ to: '/rubricas/$id/editar', params: { id: r.id } }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'),
  })

  return (
    <>
      <Cabecalho titulo="Nova rubrica" migalhas={[{ rotulo: 'Rubricas', para: '/rubricas' }, { rotulo: 'Nova' }]} />
      <div className="grid max-w-3xl gap-5">
        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="sr-only">Como criar</legend>
          {([['ia', 'Importar com IA', 'Envie a rubrica oficial e revise o que foi extraído.', Sparkles], ['vazia', 'Começar do zero', 'Crie critérios e níveis manualmente.', FilePlus2]] as const).map(([k, t, d, I]) => (
            <label key={k} className={cx('flex cursor-pointer items-start gap-3 rounded-lg border bg-superficie p-4', modo === k ? 'border-petroleo-600 ring-1 ring-petroleo-600' : 'border-cinza-300')}>
              <input type="radio" name="modo" className="mt-1 size-4 accent-petroleo-700" checked={modo === k} onChange={() => setModo(k)} />
              <span><span className="flex items-center gap-2 font-semibold"><I className="size-4" aria-hidden />{t}</span><span className="text-[14px] text-cinza-600">{d}</span></span>
            </label>
          ))}
        </fieldset>

        {modo === 'vazia' ? (
          <Cartao className="grid gap-4 p-5">
            <Campo rotulo="Nome da rubrica" obrigatorio>{(p) => <Entrada {...p} value={nome} onChange={(e) => setNome(e.target.value)} />}</Campo>
            <div><Botao disabled={!nome.trim()} carregando={criar.isPending} onClick={() => criar.mutate(api.rubricaVazia(nome.trim()))}>Criar e abrir editor</Botao></div>
          </Cartao>
        ) : (
          <Cartao className="grid gap-4 p-5">
            <div role="radiogroup" aria-label="Origem" className="flex gap-2">
              {(['texto', 'arquivo'] as const).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={fonte === f} onClick={() => setFonte(f)}
                  className={cx('h-9 rounded-full border px-4 text-[14px]', fonte === f ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-cinza-300')}>
                  {f === 'texto' ? 'Colar texto' : 'Enviar arquivo'}
                </button>
              ))}
            </div>
            {fonte === 'texto' ? (
              <Campo rotulo="Texto da rubrica" dica="Cole o texto da rubrica como está no regulamento: critérios, níveis, pontos e itens.">
                {(p) => <AreaTexto {...p} rows={8} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={'Rubrica do trabalho escrito (PDF)\nCritério 1: Tema e objetivo\nNível 0 (0 pts) ...\nNível 3 (15 pts) ...'} />}
              </Campo>
            ) : (
              <Campo rotulo="Arquivo da rubrica" dica="PDF ou texto (.txt, .md, .csv) de até 10 MB. Para Word ou Excel, salve como PDF antes." erro={arquivo && arquivo.size > api.LIMITE_ARQUIVO_RUBRICA ? 'O arquivo passa de 10 MB' : null}>
                {(p) => <input {...p} type="file" accept=".pdf,.txt,.md,.csv,.tsv,application/pdf,text/plain" className="text-[14px] file:mr-3 file:h-10 file:rounded-md file:border file:border-cinza-300 file:bg-superficie file:px-3 file:font-medium" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />}
              </Campo>
            )}
            {temChave.data === false && (
              <p className="rounded-md bg-sol-100 px-3 py-2 text-[14px] text-sol-900">
                A importação usa a IA: escolha o plano Claude (Claude Code) ou cadastre uma chave da Anthropic. <Link to="/configuracoes" className="font-semibold underline">Cadastre em Configurações</Link> ou comece do zero.
              </p>
            )}
            {erro && <p role="alert" className="text-[14px] font-medium text-erro-700">{erro}</p>}
            <div><Botao onClick={() => extrair.mutate()} carregando={extrair.isPending} disabled={fonte === 'texto' ? !texto.trim() || temChave.data === false : !arquivo || arquivo.size > api.LIMITE_ARQUIVO_RUBRICA || temChave.data === false}>
              <Sparkles className="size-4" aria-hidden />{extrair.isPending ? 'Lendo a rubrica…' : 'Extrair critérios'}</Botao></div>
            {modoIa.data === 'claude-code' && <ConsoleIa linhas={progresso} rodando={extrair.isPending} />}
          </Cartao>
        )}

        {previa && modo === 'ia' && (
          <Cartao className="p-5">
            <h2 className="text-[20px]">Confira o que foi extraído</h2>
            <p className="mt-1 text-cinza-600">{previa.criterios.length} critérios, nota máxima {fmtPontos(maximoDaRubrica(previa))}. Confira tudo no editor antes de usar: a IA pode errar.</p>
            <Campo rotulo="Nome" className="mt-4">{(p) => <Entrada {...p} value={previa.nome} onChange={(e) => setPrevia({ ...previa, nome: e.target.value })} />}</Campo>
            <ol className="mt-4 list-decimal space-y-1 pl-5">{previa.criterios.map((c) => <li key={c.id}>{c.nome}</li>)}</ol>
            <div className="mt-5 flex gap-2"><Botao onClick={() => criar.mutate(previa)} carregando={criar.isPending}>Salvar e abrir editor</Botao><Botao variante="secundario" onClick={() => setPrevia(null)}>Descartar</Botao></div>
          </Cartao>
        )}
      </div>
    </>
  )
}
