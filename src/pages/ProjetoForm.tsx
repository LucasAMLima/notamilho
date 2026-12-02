import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { FileUp, GitBranch as Github, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { statusProjeto, subcategoriaPorAno, subcategorias } from '@/lib/rotulos'
import type { StatusProjeto, TipoProjeto } from '@/lib/types'
import { Botao, Cabecalho, Cartao, Campo, Dialogo, Entrada, Erro, EsqueletoLista, Selecao, cx, useTitulo } from '@/components/ui'
import { linkGithubValido } from '@/lib/seguranca'

type Erros = Partial<Record<'nomeProjeto' | 'nomeEstudante' | 'linkProjeto' | 'arquivo' | 'anoEscolar' | 'rubricaId', string>>

export function ProjetoNovo() { return <ProjetoForm /> }
export function ProjetoEditar() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['projeto', id], queryFn: () => api.obterProjeto(id) })
  if (q.isPending) return <EsqueletoLista />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  return <ProjetoForm inicial={q.data.projeto} />
}

function ProjetoForm({ inicial }: { inicial?: api.ProjetoLinha }) {
  const editando = Boolean(inicial)
  useTitulo(editando ? 'Editar projeto' : 'Novo projeto')
  const navegar = useNavigate()
  const qc = useQueryClient()
  const rubricas = useQuery({ queryKey: ['rubricas'], queryFn: api.listarRubricas })
  const [tipo, setTipo] = useState<TipoProjeto>(inicial?.tipo ?? 'scratch')
  const [v, setV] = useState({
    nomeProjeto: inicial?.nomeProjeto ?? '', nomeEstudante: inicial?.nomeEstudante ?? '', nre: inicial?.nre ?? '',
    linkProjeto: inicial?.linkProjeto ?? '', anoEscolar: inicial?.anoEscolar ? String(inicial.anoEscolar) : '',
    status: (inicial?.status ?? 'pendente') as StatusProjeto, rubricaId: inicial?.rubricaId ?? '',
  })
  const [arquivo, setArquivo] = useState<File | null>(null)
  const [progresso, setProgresso] = useState(0)
  const [erros, setErros] = useState<Erros>({})
  const [csvAberto, setCsvAberto] = useState(false)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErros((x) => ({ ...x, [k]: undefined }))
  }
  const sub = tipo === 'scratch' ? subcategoriaPorAno(Number(v.anoEscolar) || null) : 'frontend'

  // Sugere a rubrica pelo tipo quando ainda não foi escolhida
  useEffect(() => {
    if (!rubricas.data || v.rubricaId) return
    const sugerida = rubricas.data.find((r) => r.ativa && (tipo === 'scratch' ? /scratch/i.test(r.nome) : /front/i.test(r.nome)))
    if (sugerida) { setV((x) => ({ ...x, rubricaId: sugerida.id })); setErros((e) => ({ ...e, rubricaId: undefined })) }
  }, [rubricas.data, tipo, v.rubricaId])

  const salvar = useMutation({
    mutationFn: () => api.salvarProjeto(
      { nomeProjeto: v.nomeProjeto.trim(), nomeEstudante: v.nomeEstudante.trim(), nre: v.nre.trim(), tipo, linkProjeto: tipo === 'github' ? v.linkProjeto.trim() : '', anoEscolar: tipo === 'scratch' ? Number(v.anoEscolar) : null, subcategoria: sub!, status: v.status, rubricaId: v.rubricaId },
      tipo === 'scratch' ? arquivo : null, inicial?.id, setProgresso),
    onSuccess: (p) => {
      qc.invalidateQueries()
      toast.success(editando ? 'Projeto atualizado.' : arquivo ? 'Projeto cadastrado e arquivo analisado.' : 'Projeto cadastrado.')
      navegar({ to: '/projetos/$id', params: { id: p.id } })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'),
  })

  function validar(): Erros {
    const e: Erros = {}
    if (!v.nomeProjeto.trim()) e.nomeProjeto = 'Informe o nome do projeto'
    if (!v.nomeEstudante.trim()) e.nomeEstudante = 'Informe o nome do estudante'
    if (!v.rubricaId) e.rubricaId = 'Escolha a rubrica'
    if (tipo === 'github' && !linkGithubValido(v.linkProjeto)) e.linkProjeto = 'Use o endereço do repositório, como https://github.com/usuario/projeto'
    if (tipo === 'scratch') {
      if (!sub) e.anoEscolar = 'Escolha o ano escolar para definir a subcategoria'
      if (!arquivo && !editando) e.arquivo = 'Envie o arquivo .sb3 do projeto'
      if (arquivo && !arquivo.name.toLowerCase().endsWith('.sb3')) e.arquivo = 'O arquivo precisa ter extensão .sb3'
      if (arquivo && arquivo.size > 100 * 1024 * 1024) e.arquivo = 'O arquivo passa de 100 MB'
    }
    return e
  }
  function enviar(ev: FormEvent) {
    ev.preventDefault()
    const e = validar()
    setErros(e)
    if (Object.keys(e).length) {
      const primeiro = document.querySelector<HTMLElement>('[aria-invalid="true"]')
      setTimeout(() => (document.querySelector<HTMLElement>('[aria-invalid="true"]') ?? primeiro)?.focus(), 0)
      return
    }
    salvar.mutate()
  }

  return (
    <>
      <Cabecalho titulo={editando ? 'Editar projeto' : 'Novo projeto'}
        migalhas={[{ rotulo: 'Projetos', para: '/projetos' }, ...(inicial ? [{ rotulo: inicial.nomeProjeto, para: '/projetos/$id', params: { id: inicial.id } }] : []), { rotulo: editando ? 'Editar' : 'Novo' }]}
        acoes={!editando && <Botao variante="secundario" onClick={() => setCsvAberto(true)}><FileUp className="size-4" aria-hidden />Importar CSV (GitHub)</Botao>} />

      <form onSubmit={enviar} noValidate className="grid max-w-3xl gap-6">
        <Cartao className="p-5">
          <fieldset>
            <legend className="mb-3 text-sm font-medium text-cinza-800">Tipo de projeto</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {([['scratch', 'Scratch', 'Envio do arquivo .sb3, com análise automática', Upload], ['github', 'GitHub', 'Link do repositório do site', Github]] as const).map(([k, rot, desc, Icone]) => (
                <label key={k} className={cx('flex cursor-pointer items-start gap-3 rounded-md border p-4 transition-colors', tipo === k ? 'border-petroleo-600 bg-petroleo-50 ring-1 ring-petroleo-600' : 'border-cinza-300 hover:border-cinza-400', editando && 'cursor-not-allowed opacity-70')}>
                  <input type="radio" name="tipo" value={k} checked={tipo === k} disabled={editando} onChange={() => { setTipo(k); setV((x) => ({ ...x, rubricaId: '' })) }} className="mt-1 size-4 accent-petroleo-700" />
                  <span><span className="flex items-center gap-2 font-semibold"><Icone className="size-4" aria-hidden />{rot}</span><span className="text-[14px] text-cinza-600">{desc}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
        </Cartao>

        <Cartao className="grid gap-5 p-5 sm:grid-cols-2">
          <h2 className="font-sans text-[15px] font-semibold sm:col-span-2">Identificação</h2>
          <Campo rotulo="Nome do projeto" obrigatorio erro={erros.nomeProjeto} className="sm:col-span-2">
            {(p) => <Entrada {...p} value={v.nomeProjeto} onChange={set('nomeProjeto')} />}
          </Campo>
          <Campo rotulo="Nome do estudante" obrigatorio erro={erros.nomeEstudante}>
            {(p) => <Entrada {...p} value={v.nomeEstudante} onChange={set('nomeEstudante')} autoComplete="off" />}
          </Campo>
          <Campo rotulo="NRE" dica="Núcleo Regional de Educação (opcional)">
            {(p) => <Entrada {...p} value={v.nre} onChange={set('nre')} />}
          </Campo>
        </Cartao>

        <Cartao className="grid gap-5 p-5 sm:grid-cols-2">
          <h2 className="font-sans text-[15px] font-semibold sm:col-span-2">{tipo === 'scratch' ? 'Arquivo Scratch' : 'Repositório'}</h2>
          {tipo === 'github' ? (
            <Campo rotulo="Link do repositório no GitHub" obrigatorio erro={erros.linkProjeto} className="sm:col-span-2">
              {(p) => <Entrada {...p} type="url" inputMode="url" placeholder="https://github.com/usuario/projeto" value={v.linkProjeto} onChange={set('linkProjeto')} />}
            </Campo>
          ) : (
            <>
              <Campo rotulo="Ano escolar" obrigatorio erro={erros.anoEscolar} dica={sub ? `Subcategoria: ${subcategorias[sub]}` : '6º e 7º ano = Subcategoria 1; 8º e 9º ano = Subcategoria 2'}>
                {(p) => (
                  <Selecao {...p} value={v.anoEscolar} onChange={set('anoEscolar')}>
                    <option value="">Escolha</option>
                    {[6, 7, 8, 9].map((a) => <option key={a} value={a}>{a}º ano</option>)}
                  </Selecao>
                )}
              </Campo>
              <ZonaArquivo arquivo={arquivo} atual={inicial?.sb3Nome} erro={erros.arquivo} aoEscolher={(f) => { setArquivo(f); setErros((e) => ({ ...e, arquivo: undefined })) }} progresso={salvar.isPending && arquivo ? progresso : null} />
            </>
          )}
        </Cartao>

        <Cartao className="grid gap-5 p-5 sm:grid-cols-2">
          <h2 className="font-sans text-[15px] font-semibold sm:col-span-2">Correção</h2>
          <Campo rotulo="Rubrica" obrigatorio erro={erros.rubricaId} dica={rubricas.data && !rubricas.data.length ? 'Nenhuma rubrica cadastrada ainda. Crie uma em Rubricas antes de cadastrar projetos.' : undefined}>
            {(p) => (
              <Selecao {...p} value={v.rubricaId} onChange={set('rubricaId')}>
                <option value="">Escolha</option>
                {rubricas.data?.map((r) => <option key={r.id} value={r.id}>{r.nome}{r.ativa ? '' : ' (inativa)'}</option>)}
              </Selecao>
            )}
          </Campo>
          <Campo rotulo="Status">
            {(p) => (
              <Selecao {...p} value={v.status} onChange={set('status')}>
                {Object.entries(statusProjeto).map(([k, s]) => <option key={k} value={k}>{s.rotulo}</option>)}
              </Selecao>
            )}
          </Campo>
        </Cartao>

        <div className="flex flex-wrap gap-2">
          <Botao type="submit" carregando={salvar.isPending}>{editando ? 'Salvar alterações' : 'Cadastrar projeto'}</Botao>
          <Botao variante="secundario" onClick={() => history.back()}>Cancelar</Botao>
        </div>
      </form>
      <ImportarCsv aberto={csvAberto} aoMudar={setCsvAberto} />
    </>
  )
}

function ZonaArquivo({ arquivo, atual, erro, aoEscolher, progresso }: { arquivo: File | null; atual?: string; erro?: string; aoEscolher: (f: File) => void; progresso: number | null }) {
  const ref = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  return (
    <div className="flex flex-col gap-1.5">
      <span id="rot-sb3" className="text-sm font-medium text-cinza-800">Arquivo .sb3{!atual && <span className="text-erro-700" aria-hidden> *</span>}</span>
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true) }} onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); const f = e.dataTransfer.files[0]; if (f) aoEscolher(f) }}
        className={cx('flex min-h-[92px] flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-3 py-3 text-center text-[14px]', arrastando ? 'border-petroleo-600 bg-petroleo-50' : erro ? 'border-erro-600' : 'border-cinza-300')}>
        {arquivo ? <span className="font-medium break-all">{arquivo.name} <span className="text-cinza-600">({(arquivo.size / 1048576).toFixed(1)} MB)</span></span>
          : atual ? <span className="text-cinza-700">Atual: <span className="font-medium">{atual}</span></span>
          : <span className="text-cinza-600">Arraste o arquivo aqui</span>}
        <button type="button" onClick={() => ref.current?.click()} className="font-semibold text-petroleo-700 underline-offset-2 hover:underline" aria-describedby="rot-sb3 dica-sb3">
          {arquivo || atual ? 'Trocar arquivo' : 'ou escolha no computador'}
        </button>
        <input ref={ref} type="file" accept=".sb3" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) aoEscolher(f) }} />
      </div>
      {progresso !== null && (
        <div className="h-1.5 overflow-hidden rounded bg-cinza-100" role="progressbar" aria-label="Envio do arquivo" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-petroleo-600 transition-[width]" style={{ width: `${progresso}%` }} />
        </div>
      )}
      {erro ? <p role="alert" className="text-[13px] font-medium text-erro-700">{erro}</p> : <p id="dica-sb3" className="text-[13px] text-cinza-600">Até 100 MB. A análise do projeto roda logo após o envio.</p>}
    </div>
  )
}

function ImportarCsv({ aberto, aoMudar }: { aberto: boolean; aoMudar: (v: boolean) => void }) {
  const [linhas, setLinhas] = useState<api.LinhaCsv[] | null>(null)
  const [rubricaId, setRubricaId] = useState('')
  const rubricas = useQuery({ queryKey: ['rubricas'], queryFn: api.listarRubricas })
  const qc = useQueryClient()
  const importar = useMutation({
    mutationFn: () => api.importarCsvProjetos(linhas ?? [], rubricaId),
    onSuccess: (n) => { qc.invalidateQueries(); toast.success(`${n} projetos importados.`); aoMudar(false); setLinhas(null) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Falha na importação.'),
  })
  const validas = linhas?.filter((l) => !l.erro).length ?? 0
  return (
    <Dialogo aberto={aberto} aoMudar={(v) => { aoMudar(v); if (!v) setLinhas(null) }} titulo="Importar projetos GitHub" largura="max-w-2xl"
      descricao="CSV com as colunas projeto, estudante, link e (opcional) NRE. Separador ; ou , é detectado sozinho."
      rodape={<>
        <Botao variante="secundario" onClick={() => aoMudar(false)}>Cancelar</Botao>
        <Botao disabled={!validas || !rubricaId} carregando={importar.isPending} onClick={() => importar.mutate()}>Importar {validas || ''} projetos</Botao>
      </>}>
      <Campo rotulo="Rubrica dos projetos importados" obrigatorio className="mb-4">
        {(p) => (
          <Selecao {...p} value={rubricaId} onChange={(e) => setRubricaId(e.target.value)}>
            <option value="">Escolha…</option>
            {rubricas.data?.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </Selecao>
        )}
      </Campo>
      <label className="flex flex-col gap-1.5 text-sm font-medium">Arquivo CSV
        <input type="file" accept=".csv,text/csv" className="text-[14px] file:mr-3 file:h-10 file:rounded-md file:border file:border-cinza-300 file:bg-superficie file:px-3 file:font-medium"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) setLinhas(api.lerCsvProjetos(await f.text())) }} />
      </label>
      {linhas && (
        <div className="mt-4">
          <p className="mb-2 text-[14px]"><strong>{validas}</strong> de {linhas.length} linhas prontas para importar.</p>
          <div className="max-h-72 overflow-auto rounded-md border border-cinza-200">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-cinza-50 text-left"><tr><th className="px-3 py-2">Projeto</th><th className="px-3 py-2">Estudante</th><th className="px-3 py-2">Situação</th></tr></thead>
              <tbody>{linhas.map((l, i) => (
                <tr key={i} className="border-t border-cinza-200"><td className="px-3 py-1.5">{l.nomeProjeto || '—'}</td><td className="px-3 py-1.5">{l.nomeEstudante || '—'}</td>
                  <td className={cx('px-3 py-1.5', l.erro ? 'text-erro-700' : 'text-sucesso-700')}>{l.erro ?? 'OK'}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </Dialogo>
  )
}
