import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowRight, ClipboardCheck, Plus, ScrollText } from 'lucide-react'
import * as api from '@/lib/api'
import { useSessao } from '@/lib/sessao'
import { Cabecalho, Cartao, Erro, Esqueleto, useTitulo } from '@/components/ui'

export function Inicio() {
  useTitulo('Início')
  const { usuario, pode } = useSessao()
  const q = useQuery({ queryKey: ['contadores'], queryFn: api.contadores })

  const cards = q.data
    ? [
        { rotulo: 'Pendentes', valor: q.data.pendentes, texto: 'ainda sem avaliação', status: 'pendente' },
        { rotulo: 'Em avaliação', valor: q.data.emAvaliacao, texto: 'correção começou', status: 'em_avaliacao' },
        { rotulo: 'Aguardando revisão', valor: q.data.aguardando, texto: 'falta a conferência humana', status: 'aguardando_revisao' },
        { rotulo: 'Revisados', valor: q.data.revisados, texto: 'com nota conferida', status: 'revisado' },
      ]
    : []
  const progresso = q.data ? Math.round((q.data.revisados / Math.max(1, q.data.total)) * 100) : 0

  return (
    <>
      <Cabecalho titulo={`Olá, ${usuario?.nome.split(' ')[0] ?? ''}`} subtitulo="Acompanhe o andamento da banca e retome de onde parou." />
      {q.isError ? <Cartao><Erro erro={q.error} tentarDeNovo={() => q.refetch()} /></Cartao> : (
        <>
          <section aria-labelledby="t-andamento" className="mb-8">
            <h2 id="t-andamento" className="sr-only">Andamento</h2>
            <Cartao className="mb-4 p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">Projetos com nota revisada <span className="text-cinza-600">· <span className="num">{q.data?.revisados ?? '…'}</span> de <span className="num">{q.data?.total ?? '…'}</span>{q.data?.rejeitados ? `, ${q.data.rejeitados} rejeitados` : ''}</span></p>
                {q.data ? <p className="num text-2xl font-semibold">{progresso}%</p> : <Esqueleto className="h-7 w-14" />}
              </div>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-cinza-100" role="progressbar" aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100} aria-label="Projetos revisados">
                <div className="h-full rounded-full bg-petroleo-600 transition-[width] duration-500" style={{ width: `${progresso}%` }} />
              </div>
            </Cartao>
            <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {q.isPending
                ? Array.from({ length: 4 }, (_, i) => <li key={i}><Esqueleto className="h-[116px]" /></li>)
                : cards.map((c) => (
                    <li key={c.rotulo}>
                      <Link to="/projetos" search={{ status: c.status }} className="group flex h-full w-full flex-col rounded-lg border border-cinza-200 bg-superficie p-4 text-left shadow-card transition-colors hover:border-petroleo-300 hover:bg-petroleo-50/40">
                        <span className="text-sm font-medium text-cinza-600">{c.rotulo}</span>
                        <span className="num mt-1 text-[34px] font-semibold leading-none">{c.valor}</span>
                        <span className="mt-2 flex items-center justify-between gap-2 text-[13px] text-cinza-600">{c.texto}<ArrowRight className="size-4 text-petroleo-700 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden /></span>
                      </Link>
                    </li>
                  ))}
            </ul>
          </section>

          <section aria-labelledby="t-atalhos">
            <h2 id="t-atalhos" className="mb-3 font-sans text-[15px] font-semibold">Atalhos</h2>
            <ul className="grid gap-3 md:grid-cols-3">
              {pode('admin', 'avaliador') && (
                <Atalho para="/projetos/novo" icone={<Plus className="size-5" aria-hidden />} titulo="Cadastrar projeto" texto="Scratch (.sb3) ou GitHub, um a um ou por CSV." />
              )}
              <li>
                <Link to="/avaliacoes" search={{ status: 'em_avaliacao' }}
                  className="flex h-full w-full items-start gap-3 rounded-lg border border-cinza-200 bg-superficie p-4 text-left shadow-card hover:border-petroleo-300">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-sol-100 text-sol-900"><ClipboardCheck className="size-5" aria-hidden /></span>
                  <span><span className="block font-semibold">Corrigir em andamento</span><span className="text-[14px] text-cinza-600">{q.data ? `${q.data.avaliacoesPendentes} avaliações esperando correção.` : 'Avaliações esperando correção.'}</span></span>
                </Link>
              </li>
              <Atalho para="/rubricas" icone={<ScrollText className="size-5" aria-hidden />} titulo="Ver rubricas" texto="Critérios, níveis e itens usados na correção." />
            </ul>
          </section>
        </>
      )}
    </>
  )
}

function Atalho({ para, icone, titulo, texto }: { para: string; icone: React.ReactNode; titulo: string; texto: string }) {
  return (
    <li>
      <Link to={para} className="flex h-full items-start gap-3 rounded-lg border border-cinza-200 bg-superficie p-4 shadow-card hover:border-petroleo-300">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-petroleo-50 text-petroleo-700">{icone}</span>
        <span><span className="block font-semibold">{titulo}</span><span className="text-[14px] text-cinza-600">{texto}</span></span>
      </Link>
    </li>
  )
}
