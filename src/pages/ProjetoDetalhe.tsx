import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { AlertTriangle, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { anoTexto, dataCurta, dataHora, statusProjeto } from '@/lib/rotulos'
import { NOMES_CURTOS } from '@/lib/distribuicao'
import type { Parte } from '@/lib/types'
import { ArquivosDoProjeto } from '@/components/projeto/Arquivos'
import { Abas, Botao, Cabecalho, Cartao, Confirmar, Erro, EsqueletoLista, Selo, Vazio, classeBotao, useTitulo } from '@/components/ui'
import { fmtPontos } from '@/lib/nota'

export function ProjetoDetalhe() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['projeto', id], queryFn: () => api.obterProjeto(id) })
  useTitulo(q.data?.projeto.nomeProjeto ?? 'Projeto')
  const navegar = useNavigate()
  const qc = useQueryClient()
  const nova = useMutation({
    mutationFn: () => api.criarAvaliacao(id),
    onSuccess: (r) => {
      qc.invalidateQueries()
      // Um arquivo só: o programa rejeita na hora e o professor fica na página do projeto.
      if (r.rejeitado) { toast.error(r.motivo ?? 'Projeto rejeitado.'); return }
      toast.success('Avaliação criada.')
      navegar({ to: '/avaliacoes/$id/revisar', params: { id: r.id } })
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao criar avaliação.'),
  })

  if (q.isPending) return <EsqueletoLista linhas={8} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  const { projeto: p, avaliacoes, pontos, motivo } = q.data
  const av = avaliacoes[0]
  const editor = true

  return (
    <>
      <Cabecalho titulo={p.nomeProjeto} migalhas={[{ rotulo: 'Projetos', para: '/projetos' }, { rotulo: p.nomeProjeto }]}
        subtitulo={<span className="flex flex-wrap items-center gap-2">
          {p.nomeEstudante && <><span>{p.nomeEstudante}</span><span aria-hidden>·</span></>}
          <Selo tom={statusProjeto[p.status].tom}>{statusProjeto[p.status].rotulo}</Selo>
          <Selo tom="neutro" ponto={false}>{p.arquivos}</Selo>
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
                {p.nomeEstudante && <><dt className="text-cinza-600">Estudante</dt><dd>{p.nomeEstudante}</dd></>}
                {p.nre && <><dt className="text-cinza-600">NRE</dt><dd>{p.nre}</dd></>}
                {p.anoEscolar && <><dt className="text-cinza-600">Ano escolar</dt><dd>{anoTexto(p.anoEscolar)}</dd></>}
                <dt className="text-cinza-600">Cadastrado por</dt><dd>{p.submetidoPor}, {dataCurta(p.criadoEm)}</dd>
                <dt className="text-cinza-600">Última nota</dt><dd className="num font-semibold">{p.ultimaNota !== null ? fmtPontos(p.ultimaNota) : '—'}</dd>
              </dl>
            </Cartao>
            <Cartao className="p-5">
              <h2 className="mb-1 font-sans text-[15px] font-semibold">Arquivos</h2>
              {motivo
                ? <p className="mb-3 flex items-start gap-2 text-[14px] text-erro-700" data-motivo><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{motivo}</p>
                : <p className="mb-3 text-[14px] text-cinza-600">Distribuição dos 100 pontos neste projeto: {(Object.entries(pontos) as [Parte, number][]).map(([k, v]) => `${NOMES_CURTOS[k]} ${fmtPontos(v)}`).join(' · ')}.</p>}
              <ArquivosDoProjeto projeto={p} pontos={pontos} compacto />
            </Cartao>
          </div>
        ) },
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
                  {av.desempate && (
                    <div className="mt-3 max-w-prose rounded-md border border-sol-300 bg-sol-100/50 px-3 py-2.5 text-[14px]" data-criterio-desempate>
                      <h3 className="mb-1 font-sans text-[14px] font-semibold">Critério desempate</h3>
                      <p className="text-cinza-800">{api.textoDoDesempate(av.desempate)}</p>
                    </div>
                  )}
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
