import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from '@tanstack/react-router'
import { FileText, FileUp, Link2, Presentation, Trash2, Video } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { anoTexto, statusProjeto, tamanho } from '@/lib/rotulos'
import type { AnexoArquivo, StatusProjeto, VideoRef } from '@/lib/types'
import { Botao, Cabecalho, Cartao, Campo, Dialogo, Entrada, Erro, EsqueletoLista, Selecao, cx, useTitulo } from '@/components/ui'

type Erros = Partial<Record<'nomeProjeto' | 'nomeEstudante' | 'anoEscolar' | 'pdf' | 'ppt' | 'video', string>>

export function ProjetoNovo() { return <ProjetoForm /> }
export function ProjetoEditar() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['projeto', id], queryFn: () => api.obterProjeto(id) })
  if (q.isPending) return <EsqueletoLista />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  return <ProjetoForm inicial={q.data.projeto} />
}

const EXT_PPT = ['pptx', 'pdf', 'odp']
const ext = (f: File) => f.name.split('.').pop()?.toLowerCase() ?? ''

function ProjetoForm({ inicial }: { inicial?: api.ProjetoLinha }) {
  const editando = Boolean(inicial)
  useTitulo(editando ? 'Editar projeto' : 'Novo projeto')
  const navegar = useNavigate()
  const qc = useQueryClient()
  const [v, setV] = useState({
    nomeProjeto: inicial?.nomeProjeto ?? '', nomeEstudante: inicial?.nomeEstudante ?? '', nre: inicial?.nre ?? '',
    anoEscolar: inicial?.anoEscolar ? String(inicial.anoEscolar) : '', status: (inicial?.status ?? 'pendente') as StatusProjeto,
  })
  const [anexos, setAnexos] = useState<api.AnexosEntrada>({})
  const [modoVideo, setModoVideo] = useState<'arquivo' | 'link'>(inicial?.video?.tipo ?? 'arquivo')
  const [linkVideo, setLinkVideo] = useState(inicial?.video?.tipo === 'link' ? inicial.video.endereco : '')
  const [progresso, setProgresso] = useState('')
  const [erros, setErros] = useState<Erros>({})
  const [csvAberto, setCsvAberto] = useState(false)
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => {
    setV((x) => ({ ...x, [k]: e.target.value }))
    setErros((x) => ({ ...x, [k]: undefined }))
  }
  const mudarAnexo = (k: keyof api.AnexosEntrada, valor: api.AnexosEntrada[typeof k]) => {
    setAnexos((a) => ({ ...a, [k]: valor }))
    setErros((x) => ({ ...x, [k]: undefined }))
  }

  /** O que vai para o salvamento: o link digitado vira a mudança do vídeo. */
  const anexosFinais = (): api.AnexosEntrada => {
    const a = { ...anexos }
    if (modoVideo === 'link' && a.video !== null) {
      const atual = inicial?.video?.tipo === 'link' ? inicial.video.endereco : ''
      if (linkVideo.trim() && linkVideo.trim() !== atual) a.video = { tipo: 'link', url: linkVideo.trim() }
      else if (!linkVideo.trim() && inicial?.video?.tipo === 'link') a.video = null
    }
    return a
  }

  const salvar = useMutation({
    mutationFn: () => api.salvarProjeto(
      { nomeProjeto: v.nomeProjeto.trim(), nomeEstudante: v.nomeEstudante.trim(), nre: v.nre.trim(), anoEscolar: v.anoEscolar ? Number(v.anoEscolar) : null, status: v.status },
      anexosFinais(), inicial?.id, setProgresso),
    onSuccess: (p) => {
      qc.invalidateQueries()
      toast.success(editando ? 'Projeto atualizado.' : 'Projeto cadastrado.')
      navegar({ to: '/projetos/$id', params: { id: p.id } })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'),
    onSettled: () => setProgresso(''),
  })

  function validar(): Erros {
    const e: Erros = {}
    if (!v.nomeProjeto.trim()) e.nomeProjeto = 'Informe o nome do projeto'
    if (!v.nomeEstudante.trim()) e.nomeEstudante = 'Informe o nome do estudante'
    if (anexos.pdf && ext(anexos.pdf) !== 'pdf') e.pdf = 'O arquivo precisa ser .pdf'
    if (anexos.ppt) {
      if (ext(anexos.ppt) === 'ppt') e.ppt = 'Arquivos .ppt antigos não são aceitos. No PowerPoint, salve como .pptx ou PDF.'
      else if (!EXT_PPT.includes(ext(anexos.ppt))) e.ppt = 'Use .pptx, .pdf ou .odp'
    }
    if (anexos.video && anexos.video.tipo === 'arquivo' && !api.EXT_VIDEO.includes(ext(anexos.video.arquivo))) e.video = `Use um vídeo ${api.EXT_VIDEO.map((x) => `.${x}`).join(', ')}`
    if (modoVideo === 'link' && linkVideo.trim() && !api.linkVideoValido(linkVideo)) e.video = 'Use um link https, como https://youtu.be/… ou https://drive.google.com/…'
    // PDF e PPT juntos não são aceitos: só um dos dois, junto com o vídeo.
    const fica = (x: 'pdf' | 'ppt') => (anexos[x] === undefined ? !!inicial?.[x] : !!anexos[x])
    if (fica('pdf') && fica('ppt') && !e.ppt) e.ppt = 'Envie o PDF ou o PPT, não os dois. Remova um deles.'
    return e
  }
  function enviar(ev: FormEvent) {
    ev.preventDefault()
    const e = validar()
    setErros(e)
    if (Object.keys(e).length) {
      setTimeout(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    salvar.mutate()
  }

  return (
    <>
      <Cabecalho titulo={editando ? 'Editar projeto' : 'Novo projeto'}
        migalhas={[{ rotulo: 'Projetos', para: '/projetos' }, ...(inicial ? [{ rotulo: inicial.nomeProjeto, para: '/projetos/$id', params: { id: inicial.id } }] : []), { rotulo: editando ? 'Editar' : 'Novo' }]}
        acoes={!editando && <Botao variante="secundario" onClick={() => setCsvAberto(true)}><FileUp className="size-4" aria-hidden />Importar lista (CSV)</Botao>} />

      <form onSubmit={enviar} noValidate className="grid max-w-3xl gap-6">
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
          <Campo rotulo="Ano escolar" erro={erros.anoEscolar} dica="Opcional">
            {(p) => (
              <Selecao {...p} value={v.anoEscolar} onChange={set('anoEscolar')}>
                <option value="">Não informado</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((a) => <option key={a} value={a}>{a <= 9 ? anoTexto(a) : `${anoTexto(a)} (ensino médio)`}</option>)}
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

        <Cartao className="grid gap-5 p-5">
          <div>
            <h2 className="font-sans text-[15px] font-semibold">Arquivos do projeto</h2>
            <p className="text-[14px] text-cinza-600">Envie o PDF ou o PPT (só um dos dois) e o vídeo. Projeto com um arquivo só é rejeitado ao criar a avaliação.</p>
          </div>
          <SlotArquivo rotulo="PDF (trabalho escrito)" icone={<FileText className="size-4" aria-hidden />} accept=".pdf,application/pdf"
            dica="Até 200 MB. Fica copiado na pasta de dados do programa."
            atual={inicial?.pdf ?? null} valor={anexos.pdf} erro={erros.pdf} aoMudar={(f) => mudarAnexo('pdf', f)} />
          <SlotArquivo rotulo="Apresentação (PPT)" icone={<Presentation className="size-4" aria-hidden />} accept=".pptx,.pdf,.odp"
            dica="Arquivo .pptx, .pdf ou .odp, até 300 MB. Se for um .ppt antigo, salve como .pptx no PowerPoint."
            atual={inicial?.ppt ?? null} valor={anexos.ppt} erro={erros.ppt} aoMudar={(f) => mudarAnexo('ppt', f)} />
          <SlotVideo atual={inicial?.video ?? null} valor={anexos.video} modo={modoVideo} aoMudarModo={setModoVideo}
            link={linkVideo} aoMudarLink={(t) => { setLinkVideo(t); setErros((x) => ({ ...x, video: undefined })) }}
            erro={erros.video} aoMudar={(x) => mudarAnexo('video', x)} />
          {progresso && <p role="status" className="text-[14px] text-petroleo-800">{progresso}</p>}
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

/** Um arquivo (PDF ou apresentação): mostra o atual e permite trocar, arrastar ou remover. */
function SlotArquivo({ rotulo, icone, accept, dica, atual, valor, erro, aoMudar }: {
  rotulo: string; icone: ReactNode; accept: string; dica: string
  atual: AnexoArquivo | null; valor: File | null | undefined; erro?: string; aoMudar: (f: File | null | undefined) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const removido = valor === null
  const mostra = valor ? { nome: valor.name, tamanho: valor.size } : !removido && atual ? atual : null
  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center gap-2 text-sm font-medium text-cinza-800">{icone}{rotulo}</span>
      <div
        onDragOver={(e) => { e.preventDefault(); setArrastando(true) }} onDragLeave={() => setArrastando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastando(false); const f = e.dataTransfer.files[0]; if (f) aoMudar(f) }}
        className={cx('flex min-h-[72px] flex-wrap items-center justify-between gap-3 rounded-md border-2 border-dashed px-4 py-3 text-[14px]', arrastando ? 'border-petroleo-600 bg-petroleo-50' : erro ? 'border-erro-600' : 'border-cinza-300')}>
        <span className="min-w-0 break-all">
          {mostra ? <><span className="font-medium">{mostra.nome}</span> <span className="text-cinza-600">({tamanho(mostra.tamanho)}){valor ? ' · novo' : ''}</span></>
            : <span className="text-cinza-600">{removido ? 'Será removido ao salvar.' : 'Nenhum arquivo. Arraste aqui ou escolha.'}</span>}
        </span>
        <span className="flex gap-2">
          <Botao tamanho="sm" variante="secundario" onClick={() => ref.current?.click()} aria-invalid={erro ? true : undefined}>{mostra ? 'Trocar' : 'Escolher arquivo'}</Botao>
          {(mostra || removido) && (
            <Botao tamanho="sm" variante="fantasma" onClick={() => aoMudar(removido || (valor && !atual) ? undefined : valor ? undefined : null)}>
              {removido ? 'Desfazer' : valor ? 'Cancelar troca' : <><Trash2 className="size-4" aria-hidden />Remover</>}
            </Botao>
          )}
        </span>
        <input ref={ref} type="file" accept={accept} className="sr-only" tabIndex={-1} aria-label={rotulo} onChange={(e) => { const f = e.target.files?.[0]; if (f) aoMudar(f); e.target.value = '' }} />
      </div>
      {erro ? <p role="alert" className="text-[13px] font-medium text-erro-700">{erro}</p> : <p className="text-[13px] text-cinza-600">{dica}</p>}
    </div>
  )
}

/** Vídeo: não é copiado. Guarda o caminho do arquivo no computador ou um link. */
function SlotVideo({ atual, valor, modo, aoMudarModo, link, aoMudarLink, erro, aoMudar }: {
  atual: VideoRef | null; valor: api.AnexosEntrada['video']; modo: 'arquivo' | 'link'; aoMudarModo: (m: 'arquivo' | 'link') => void
  link: string; aoMudarLink: (t: string) => void; erro?: string; aoMudar: (v: api.AnexosEntrada['video']) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  const removido = valor === null
  const arquivoNovo = valor && valor.tipo === 'arquivo' ? valor.arquivo : null
  const arquivoAtual = !removido && atual?.tipo === 'arquivo' ? atual : null
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 flex items-center gap-2 text-sm font-medium text-cinza-800"><Video className="size-4" aria-hidden />Vídeo</legend>
      <div className="flex flex-wrap gap-4 text-[14px]">
        {([['arquivo', 'Arquivo no computador'], ['link', 'Link (YouTube, Drive…)']] as const).map(([k, r]) => (
          <label key={k} className="flex items-center gap-2">
            <input type="radio" name="modo-video" checked={modo === k} onChange={() => aoMudarModo(k)} className="size-4 accent-petroleo-700" />{r}
          </label>
        ))}
      </div>
      {modo === 'arquivo' ? (
        <div className={cx('flex min-h-[60px] flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 text-[14px]', erro ? 'border-erro-600' : 'border-cinza-300')}>
          <span className="min-w-0 break-all">
            {arquivoNovo ? <><span className="font-medium">{arquivoNovo.name}</span> <span className="text-cinza-600">· novo</span></>
              : arquivoAtual ? <><span className="font-medium">{arquivoAtual.nome}</span><span className="block text-[13px] text-cinza-600">{arquivoAtual.endereco}</span></>
              : <span className="text-cinza-600">{removido ? 'Será removido ao salvar.' : 'Nenhum vídeo escolhido.'}</span>}
          </span>
          <span className="flex gap-2">
            <Botao tamanho="sm" variante="secundario" onClick={() => ref.current?.click()} aria-invalid={erro ? true : undefined}>{arquivoNovo || arquivoAtual ? 'Trocar' : 'Escolher vídeo'}</Botao>
            {(arquivoNovo || arquivoAtual || removido) && (
              <Botao tamanho="sm" variante="fantasma" onClick={() => aoMudar(removido || arquivoNovo ? undefined : null)}>{removido ? 'Desfazer' : arquivoNovo ? 'Cancelar troca' : 'Remover'}</Botao>
            )}
          </span>
          <input ref={ref} type="file" accept={api.EXT_VIDEO.map((x) => `.${x}`).join(',')} className="sr-only" tabIndex={-1} aria-label="Arquivo de vídeo"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) aoMudar({ tipo: 'arquivo', arquivo: f }); e.target.value = '' }} />
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <Link2 className="size-4 shrink-0 text-cinza-600" aria-hidden />
          <Entrada type="url" inputMode="url" aria-label="Link do vídeo" placeholder="https://youtu.be/…" value={link}
            aria-invalid={erro ? true : undefined} onChange={(e) => { aoMudarLink(e.target.value); if (valor !== undefined) aoMudar(undefined) }} />
        </div>
      )}
      {erro ? <p role="alert" className="text-[13px] font-medium text-erro-700">{erro}</p>
        : <p className="text-[13px] text-cinza-600">O vídeo não é copiado: o programa guarda só onde ele está. Se o arquivo for movido ou apagado, escolha de novo. O vídeo é corrigido só pelo professor e não entra na cópia de segurança.</p>}
    </fieldset>
  )
}

function ImportarCsv({ aberto, aoMudar }: { aberto: boolean; aoMudar: (v: boolean) => void }) {
  const [linhas, setLinhas] = useState<api.LinhaCsv[] | null>(null)
  const qc = useQueryClient()
  const importar = useMutation({
    mutationFn: () => api.importarCsvProjetos(linhas ?? []),
    onSuccess: (n) => { qc.invalidateQueries(); toast.success(`${n} projetos importados. Anexe os arquivos em cada projeto.`); aoMudar(false); setLinhas(null) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Falha na importação.'),
  })
  const validas = linhas?.filter((l) => !l.erro).length ?? 0
  return (
    <Dialogo aberto={aberto} aoMudar={(v) => { aoMudar(v); if (!v) setLinhas(null) }} titulo="Importar lista de projetos" largura="max-w-2xl"
      descricao="CSV com as colunas projeto, estudante e, se quiser, NRE e ano. Separador ; ou , é detectado sozinho. Os arquivos (PDF, PPT, vídeo) são anexados depois, em cada projeto."
      rodape={<>
        <Botao variante="secundario" onClick={() => aoMudar(false)}>Cancelar</Botao>
        <Botao disabled={!validas} carregando={importar.isPending} onClick={() => importar.mutate()}>Importar {validas || ''} projetos</Botao>
      </>}>
      <label className="flex flex-col gap-1.5 text-sm font-medium">Arquivo CSV
        <input type="file" accept=".csv,text/csv" className="text-[14px] file:mr-3 file:h-10 file:rounded-md file:border file:border-cinza-300 file:bg-superficie file:px-3 file:font-medium"
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) setLinhas(api.lerCsvProjetos(await f.text())) }} />
      </label>
      {linhas && (
        <div className="mt-4">
          <p className="mb-2 text-[14px]"><strong>{validas}</strong> de {linhas.length} linhas prontas para importar.</p>
          <div className="max-h-72 overflow-auto rounded-md border border-cinza-200">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-cinza-50 text-left"><tr><th className="px-3 py-2">Projeto</th><th className="px-3 py-2">Estudante</th><th className="px-3 py-2">Ano</th><th className="px-3 py-2">Situação</th></tr></thead>
              <tbody>{linhas.map((l, i) => (
                <tr key={i} className="border-t border-cinza-200"><td className="px-3 py-1.5">{l.nomeProjeto || '—'}</td><td className="px-3 py-1.5">{l.nomeEstudante || '—'}</td><td className="px-3 py-1.5">{l.anoEscolar || '—'}</td>
                  <td className={cx('px-3 py-1.5', l.erro ? 'text-erro-700' : 'text-sucesso-700')}>{l.erro ?? 'OK'}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      )}
    </Dialogo>
  )
}
