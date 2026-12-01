import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { FolderPlus, Plus, Search } from 'lucide-react'
import { useDeferredValue } from 'react'
import * as api from '@/lib/api'
import { useFiltroUrl } from '@/lib/filtros'
import { dataCurta, statusProjeto, subcategoriaCurta, subcategorias, tipos } from '@/lib/rotulos'
import { useSessao } from '@/lib/sessao'
import type { StatusProjeto, Subcategoria } from '@/lib/types'
import { Botao, Cabecalho, CabecalhoOrdenavel, Cartao, Entrada, Erro, EsqueletoLista, Paginacao, Selecao, Selo, Vazio, classeBotao, useTitulo } from '@/components/ui'
import { fmtPontos } from '@/lib/nota'

export function Projetos() {
  useTitulo('Projetos')
  const { pode } = useSessao()
  const { f, definir, limpar } = useFiltroUrl({ campo: 'criadoEm', direcao: 'desc' })
  const busca = useDeferredValue(f.busca)
  const filtro: api.FiltroProjetos = { busca, status: f.status as StatusProjeto | '', subcategoria: f.subcategoria as Subcategoria | '', pagina: f.pagina, ordem: f.ordem }
  const q = useQuery({ queryKey: ['projetos', filtro], queryFn: () => api.listarProjetos(filtro), placeholderData: keepPreviousData })
  const filtrando = Boolean(f.busca || f.status || f.subcategoria)

  return (
    <>
      <Cabecalho titulo="Projetos" subtitulo={q.data ? `${q.data.total} ${filtrando ? 'encontrados' : 'cadastrados'}` : 'Carregando…'}
        acoes={pode('admin', 'avaliador') && <Link to="/projetos/novo" className={classeBotao('primario')}><Plus className="size-4" aria-hidden />Novo projeto</Link>} />

      <Cartao>
        <div role="search" className="grid gap-3 border-b border-cinza-200 p-4 sm:grid-cols-[minmax(0,1fr)_200px_240px]">
          <div className="relative">
            <label htmlFor="busca-projetos" className="sr-only">Buscar por projeto, estudante ou NRE</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cinza-500" aria-hidden />
            <Entrada id="busca-projetos" type="search" placeholder="Buscar projeto, estudante ou NRE" className="pl-9" value={f.busca} onChange={(e) => definir({ busca: e.target.value, pagina: 1 })} />
          </div>
          <div>
            <label htmlFor="f-status" className="sr-only">Status</label>
            <Selecao id="f-status" value={f.status} onChange={(e) => definir({ status: e.target.value, pagina: 1 })}>
              <option value="">Todos os status</option>
              {Object.entries(statusProjeto).map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
            </Selecao>
          </div>
          <div>
            <label htmlFor="f-sub" className="sr-only">Subcategoria</label>
            <Selecao id="f-sub" value={f.subcategoria} onChange={(e) => definir({ subcategoria: e.target.value, pagina: 1 })}>
              <option value="">Todas as subcategorias</option>
              {Object.entries(subcategorias).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Selecao>
          </div>
        </div>

        {q.isPending ? <EsqueletoLista /> : q.isError ? <Erro erro={q.error} tentarDeNovo={() => q.refetch()} /> : q.data.total === 0 ? (
          filtrando
            ? <Vazio titulo="Nenhum projeto com esses filtros" texto="Tente outro termo ou limpe os filtros." acao={<Botao variante="secundario" onClick={limpar}>Limpar filtros</Botao>} />
            : <Vazio icone={<FolderPlus className="size-6" aria-hidden />} titulo="Nenhum projeto ainda" texto="Cadastre o primeiro projeto ou importe uma lista de repositórios GitHub." acao={pode('admin', 'avaliador') && <Link to="/projetos/novo" className={classeBotao('primario')}>Novo projeto</Link>} />
        ) : (
          <div aria-busy={q.isFetching}>
            <table className="hidden w-full text-[14px] md:table">
              <caption className="sr-only">Lista de projetos</caption>
              <thead className="bg-cinza-50 text-cinza-600">
                <tr>
                  <CabecalhoOrdenavel campo="nomeProjeto" rotulo="Projeto" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="subcategoria" rotulo="Categoria" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="status" rotulo="Status" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <th scope="col" className="px-4 py-2.5 text-left font-medium hidden xl:table-cell">Responsáveis</th>
                  <CabecalhoOrdenavel campo="ultimaNota" rotulo="Nota" alinhar="right" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="criadoEm" rotulo="Cadastro" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                </tr>
              </thead>
              <tbody>
                {q.data.itens.map((p) => (
                  <tr key={p.id} className="border-t border-cinza-200 hover:bg-petroleo-50/40">
                    <td className="px-4 py-3">
                      <Link to="/projetos/$id" params={{ id: p.id }} className="font-semibold text-tinta hover:text-petroleo-700 hover:underline">{p.nomeProjeto}</Link>
                      <div className="text-[13px] text-cinza-600">{p.nomeEstudante}{p.nre && ` · NRE ${p.nre}`}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{tipos[p.tipo]} · {subcategoriaCurta[p.subcategoria]}</td>
                    <td className="px-4 py-3"><Selo tom={statusProjeto[p.status].tom}>{statusProjeto[p.status].rotulo}</Selo></td>
                    <td className="px-4 py-3 text-[13px] text-cinza-700 hidden xl:table-cell">Enviou: {p.submetidoPor}<br />Avaliou: {p.avaliadoPor}</td>
                    <td className="num px-4 py-3 text-right text-[16px] font-semibold">{p.ultimaNota !== null ? fmtPontos(p.ultimaNota) : <span className="text-cinza-400">—</span>}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-cinza-600">{dataCurta(p.criadoEm)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-cinza-200 md:hidden">
              {q.data.itens.map((p) => (
                <li key={p.id}>
                  <Link to="/projetos/$id" params={{ id: p.id }} className="flex items-start justify-between gap-3 px-4 py-3.5 active:bg-petroleo-50">
                    <span className="min-w-0">
                      <span className="block font-semibold">{p.nomeProjeto}</span>
                      <span className="block text-[13px] text-cinza-600">{p.nomeEstudante} · {tipos[p.tipo]} {subcategoriaCurta[p.subcategoria]}</span>
                      <Selo className="mt-2" tom={statusProjeto[p.status].tom}>{statusProjeto[p.status].rotulo}</Selo>
                    </span>
                    <span className="num shrink-0 text-xl font-semibold">{p.ultimaNota !== null ? fmtPontos(p.ultimaNota) : <span className="text-cinza-400">—</span>}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <Paginacao pagina={q.data.pagina} porPagina={q.data.porPagina} total={q.data.total} aoMudar={(pagina) => { definir({ pagina }); document.getElementById('conteudo')?.scrollIntoView() }} />
          </div>
        )}
      </Cartao>
    </>
  )
}
