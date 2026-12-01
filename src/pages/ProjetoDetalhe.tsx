import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { ExternalLink, FileArchive, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { dataCurta, dataHora, statusProjeto, subcategorias, tipos } from '@/lib/rotulos'
import { useSessao } from '@/lib/sessao'
import type { Sb3Evidencias } from '@/lib/types'
import { Abas, Botao, Cabecalho, Cartao, Confirmar, Erro, EsqueletoLista, Selo, Vazio, classeBotao, useTitulo } from '@/components/ui'
import { hrefSeguro } from '@/lib/seguranca'
import { fmtPontos } from '@/lib/nota'

export function ProjetoDetalhe() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['projeto', id], queryFn: () => api.obterProjeto(id) })
  useTitulo(q.data?.projeto.nomeProjeto ?? 'Projeto')
  const { pode } = useSessao()
  const navegar = useNavigate()
  const qc = useQueryClient()
  const nova = useMutation({
    mutationFn: () => api.criarAvaliacao(id),
    onSuccess: (aid) => { qc.invalidateQueries(); toast.success('Avaliação criada.'); navegar({ to: '/avaliacoes/$id/revisar', params: { id: aid } }) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao criar avaliação.'),
  })
  const reanalisar = useMutation({
    mutationFn: () => api.reanalisarSb3(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['projeto', id] }); toast.success('Análise atualizada.') },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao reanalisar.'),
  })

  if (q.isPending) return <EsqueletoLista linhas={8} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  const { projeto: p, avaliacoes } = q.data
  const av = avaliacoes[0]
  const editor = pode('admin', 'avaliador')

  return (
    <>
      <Cabecalho titulo={p.nomeProjeto} migalhas={[{ rotulo: 'Projetos', para: '/projetos' }, { rotulo: p.nomeProjeto }]}
        subtitulo={<span className="flex flex-wrap items-center gap-2">
          <span>{p.nomeEstudante}</span><span aria-hidden>·</span>
          <Selo tom={statusProjeto[p.status].tom}>{statusProjeto[p.status].rotulo}</Selo>
          <Selo tom="neutro" ponto={false}>{tipos[p.tipo]}</Selo>
          <Selo tom="neutro" ponto={false}>{subcategorias[p.subcategoria]}</Selo>
        </span>}
        acoes={editor && <>
          {av
            ? <Link to="/avaliacoes/$id/revisar" params={{ id: av.id }} className={classeBotao('primario')}>{av.status === 'em_avaliacao' ? 'Corrigir' : 'Revisar avaliação'}</Link>
            : <Botao onClick={() => nova.mutate()} carregando={nova.isPending}><Plus className="size-4" aria-hidden />Criar avaliação</Botao>}
          <Link to="/projetos/$id/editar" params={{ id }} className={classeBotao('secundario')}><Pencil className="size-4" aria-hidden />Editar</Link>
          <Confirmar titulo="Excluir projeto?" rotuloConfirmar="Excluir projeto"
            texto={<>O projeto <strong>{p.nomeProjeto}</strong> {av ? 'e a avaliação dele serão apagados' : 'será apagado'}. Não dá para desfazer.</>}
            aoConfirmar={async () => { await api.excluirProjeto(id); qc.invalidateQueries(); toast.success('Projeto excluído.'); navegar({ to: '/projetos' }) }}
            gatilho={(abrir) => <Botao variante="secundario" onClick={abrir} aria-label="Excluir projeto"><Trash2 className="size-4 text-erro-700" aria-hidden /></Botao>} />
        </>} />

      <Abas padrao={av ? 'avaliacao' : 'geral'} abas={[
        { id: 'geral', rotulo: 'Visão geral', conteudo: (
          <div className="grid gap-4 lg:grid-cols-2">
            <Cartao className="p-5">
              <h2 className="mb-3 font-sans text-[15px] font-semibold">Dados do projeto</h2>
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-2.5 text-[15px]">
                <dt className="text-cinza-600">Estudante</dt><dd>{p.nomeEstudante}</dd>
                <dt className="text-cinza-600">NRE</dt><dd>{p.nre || '—'}</dd>
                {p.anoEscolar && <><dt className="text-cinza-600">Ano escolar</dt><dd>{p.anoEscolar}º ano</dd></>}
                <dt className="text-cinza-600">Rubrica</dt><dd>{p.rubricaNome}</dd>
                <dt className="text-cinza-600">Enviado por</dt><dd>{p.submetidoPor}, {dataCurta(p.criadoEm)}</dd>
                <dt className="text-cinza-600">Última nota</dt><dd className="num font-semibold">{p.ultimaNota !== null ? fmtPontos(p.ultimaNota) : '—'}</dd>
              </dl>
            </Cartao>
            <Cartao className="p-5">
              <h2 className="mb-3 font-sans text-[15px] font-semibold">{p.tipo === 'github' ? 'Repositório' : 'Arquivo'}</h2>
              {p.tipo === 'github' && !hrefSeguro(p.linkProjeto) ? (
                <p className="break-all text-cinza-600">{p.linkProjeto || '—'} <span className="text-[14px]">(link inválido, não aberto)</span></p>
              ) : p.tipo === 'github' ? (
                <a href={hrefSeguro(p.linkProjeto)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 break-all font-medium text-petroleo-700 hover:underline">
                  {p.linkProjeto}<ExternalLink className="size-4 shrink-0" aria-hidden /><span className="sr-only">(abre em nova aba)</span>
                </a>
              ) : (
                <p className="flex items-center gap-2"><FileArchive className="size-5 text-cinza-600" aria-hidden /><span className="font-medium break-all">{p.sb3Nome}</span></p>
              )}
              {p.sb3AnalisadoEm && <p className="mt-2 text-[14px] text-cinza-600">Analisado em {dataHora(p.sb3AnalisadoEm)}</p>}
            </Cartao>
          </div>
        ) },
        ...(p.tipo === 'scratch' ? [{ id: 'analise', rotulo: 'Análise Scratch', conteudo: (
          p.sb3Evidencias ? <AnaliseSb3 ev={p.sb3Evidencias} acao={editor && <Botao variante="secundario" tamanho="sm" carregando={reanalisar.isPending} onClick={() => reanalisar.mutate()}><RefreshCw className="size-4" aria-hidden />Reanalisar</Botao>} />
            : <Cartao><Vazio titulo="Sem análise" texto="O arquivo ainda não foi analisado." acao={editor && <Botao onClick={() => reanalisar.mutate()} carregando={reanalisar.isPending}>Analisar agora</Botao>} /></Cartao>
        ) }] : []),
        { id: 'avaliacao', rotulo: 'Avaliação', conteudo: (
          !av
            ? <Cartao><Vazio titulo="Ainda sem avaliação" texto="Cada projeto tem uma única avaliação. Crie a avaliação para começar a correção." acao={editor && <Botao onClick={() => nova.mutate()} carregando={nova.isPending}>Criar avaliação</Botao>} /></Cartao>
            : <Cartao className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Selo tom={statusProjeto[av.status].tom}>{statusProjeto[av.status].rotulo}</Selo>
                    {av.revisadoHumanamente && <span className="text-[13px] text-sucesso-700">Conferida por pessoa</span>}
                  </div>
                  <p className="mt-1.5 text-[14px] text-cinza-600">{av.avaliador} · atualizada em {dataHora(av.atualizadoEm)}</p>
                  {av.resumo && <p className="mt-3 max-w-prose">{av.resumo}</p>}
                </div>
                <div className="flex items-center gap-4">
                  <span className="num text-[34px] font-semibold">{av.notaFinal !== null ? fmtPontos(av.notaFinal) : <span className="text-cinza-400">—</span>}</span>
                  <Link to="/avaliacoes/$id/historico" params={{ id: av.id }} className={classeBotao('fantasma', 'sm')}>Histórico</Link>
                  <Link to="/avaliacoes/$id/revisar" params={{ id: av.id }} className={classeBotao(av.status === 'em_avaliacao' ? 'primario' : 'secundario', 'sm')}>{av.status === 'em_avaliacao' ? 'Corrigir' : 'Revisar'}</Link>
                </div>
              </Cartao>
        ) },
      ]} />
    </>
  )
}

export function AnaliseSb3({ ev, acao, compacto }: { ev: Sb3Evidencias; acao?: React.ReactNode; compacto?: boolean }) {
  const numeros: [string, number][] = [
    ['Atores', ev.totais.sprites], ['Scripts', ev.totais.scripts], ['Blocos', ev.totais.blocos], ['Variáveis', ev.totais.variaveis],
    ['Listas', ev.totais.listas], ['Fantasias', ev.totais.fantasias], ['Sons', ev.totais.sons], ['Blocos próprios', ev.totais.blocosProprios],
  ]
  return (
    <div className="grid gap-4">
      <Cartao className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-sans text-[15px] font-semibold">Resumo da análise</h2>{acao}
        </div>
        <dl className={`grid gap-3 ${compacto ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-4'}`}>
          {numeros.map(([r, n]) => (
            <div key={r} className="rounded-md bg-cinza-50 px-3 py-2.5"><dt className="text-[13px] text-cinza-600">{r}</dt><dd className="num text-[22px] font-semibold leading-tight">{n}</dd></div>
          ))}
        </dl>
        {ev.eventos.length > 0 && (
          <div className="mt-4"><p className="mb-1.5 text-[13px] font-medium text-cinza-600">Eventos usados</p>
            <ul className="flex flex-wrap gap-1.5">{ev.eventos.map((e) => <li key={e}><Selo ponto={false}>{e}</Selo></li>)}</ul></div>
        )}
      </Cartao>
      <Cartao>
        <h2 className="border-b border-cinza-200 px-5 py-3 font-sans text-[15px] font-semibold">Atores e scripts</h2>
        <ul className="divide-y divide-cinza-200">
          {ev.sprites.map((s, i) => (
            <li key={i}>
              <details className="group">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-2.5 hover:bg-cinza-50">
                  <span className="font-medium">{s.nome}</span>
                  <span className="text-[13px] text-cinza-600">{s.scripts} scripts · {s.blocos} blocos · {s.fantasias} fantasias · {s.sons} sons</span>
                </summary>
                <div className="px-5 pb-4 text-[14px]">
                  {s.eventos.length > 0 && <p className="text-cinza-700"><span className="font-medium">Eventos:</span> {s.eventos.join('; ')}</p>}
                  {s.simulacao.length > 0 && (
                    <><p className="mt-2 font-medium">Simulação estática</p>
                      <ul className="mt-1 list-disc pl-5 text-cinza-700">{s.simulacao.map((x, k) => <li key={k}>{x}</li>)}</ul></>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      </Cartao>
    </div>
  )
}
