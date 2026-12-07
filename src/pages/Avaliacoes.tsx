import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Download, FileText, Search } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { useFiltroUrl } from '@/lib/filtros'
import { anoTexto, dataCurta, statusAvaliacao } from '@/lib/rotulos'
import type { StatusAvaliacao } from '@/lib/types'
import { Botao, Cabecalho, CabecalhoOrdenavel, Cartao, Entrada, Erro, EsqueletoLista, Paginacao, Selecao, Selo, Vazio, useTitulo } from '@/components/ui'
import { fmtPontos } from '@/lib/nota'
import { noPrograma, ponte } from '@/lib/armazenamento'
import { htmlRelatorio } from '@/lib/relatorio'

export function Avaliacoes() {
  useTitulo('Avaliações')
  const { f, definir, limpar } = useFiltroUrl({ campo: 'atualizadoEm', direcao: 'desc' })
  const busca = useDeferredValue(f.busca)
  const filtro: api.FiltroAvaliacoes = { busca, status: f.status as StatusAvaliacao | '', ano: f.ano, pagina: f.pagina, ordem: f.ordem }
  const q = useQuery({ queryKey: ['avaliacoes', filtro], queryFn: () => api.listarAvaliacoes(filtro), placeholderData: keepPreviousData })
  const anos = useQuery({ queryKey: ['anos'], queryFn: api.anosEscolares })
  const [exportando, setExportando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const filtrando = Boolean(f.busca || f.status || f.ano)

  async function exportar() {
    setExportando(true)
    try {
      const csv = await api.exportarCsv(filtro)
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: `avaliacoes-agrinho-${new Date().toISOString().slice(0, 10)}.csv` })
      a.click()
      URL.revokeObjectURL(url)
      toast.success(`CSV gerado com ${q.data?.total ?? 0} avaliações.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível exportar.')
    } finally { setExportando(false) }
  }

  /** Relatório em PDF das avaliações do filtro atual: nome do projeto, pontuação e resumo. */
  async function gerarRelatorio() {
    setGerando(true)
    try {
      const linhas = await api.dadosRelatorio(filtro)
      const descricao = [
        f.busca && `busca "${f.busca}"`,
        f.status && statusAvaliacao[f.status as StatusAvaliacao]?.rotulo,
        f.ano && anoTexto(Number(f.ano)),
      ].filter(Boolean).join(' · ')
      const html = htmlRelatorio(linhas, { filtro: descricao })
      const caminho = await ponte.gerarRelatorioPdf(html, `relatorio-avaliacoes-${new Date().toISOString().slice(0, 10)}.pdf`)
      if (caminho) toast.success(`Relatório salvo com ${linhas.length} ${linhas.length === 1 ? 'avaliação' : 'avaliações'}.`, { description: caminho })
      else if (!noPrograma) toast.info('Relatório aberto em outra aba. Use Ctrl+P → Salvar como PDF.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.')
    } finally { setGerando(false) }
  }

  return (
    <>
      <Cabecalho titulo="Avaliações" subtitulo={q.data ? `${q.data.total} ${filtrando ? 'encontradas' : 'no total'}` : 'Carregando…'}
        acoes={<>
          <Botao variante="secundario" onClick={exportar} carregando={exportando} disabled={!q.data?.total}><Download className="size-4" aria-hidden />Exportar CSV{filtrando ? ' do filtro' : ''}</Botao>
          <Botao onClick={gerarRelatorio} carregando={gerando} disabled={!q.data?.total}><FileText className="size-4" aria-hidden />Gerar relatórios</Botao>
        </>} />
      <Cartao>
        <div role="search" className="grid gap-3 border-b border-cinza-200 p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_200px]">
          <div className="relative">
            <label htmlFor="busca-av" className="sr-only">Buscar por projeto ou estudante</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cinza-500" aria-hidden />
            <Entrada id="busca-av" type="search" placeholder="Buscar projeto ou estudante" className="pl-9" value={f.busca} onChange={(e) => definir({ busca: e.target.value, pagina: 1 })} />
          </div>
          <div><label htmlFor="fa-status" className="sr-only">Status</label>
            <Selecao id="fa-status" value={f.status} onChange={(e) => definir({ status: e.target.value, pagina: 1 })}>
              <option value="">Todos os status</option>
              {Object.entries(statusAvaliacao).filter(([k]) => k !== 'pendente').map(([k, v]) => <option key={k} value={k}>{v.rotulo}</option>)}
            </Selecao></div>
          <div><label htmlFor="fa-ano" className="sr-only">Ano escolar</label>
            <Selecao id="fa-ano" value={f.ano} onChange={(e) => definir({ ano: e.target.value, pagina: 1 })}>
              <option value="">Todos os anos</option>
              {anos.data?.map((a) => <option key={a} value={a}>{anoTexto(a)}</option>)}
            </Selecao></div>
        </div>
        {q.isPending ? <EsqueletoLista /> : q.isError ? <Erro erro={q.error} tentarDeNovo={() => q.refetch()} /> : q.data.total === 0 ? (
          <Vazio titulo={filtrando ? 'Nenhuma avaliação com esses filtros' : 'Nenhuma avaliação ainda'}
            texto={filtrando ? 'Tente outro termo ou limpe os filtros.' : 'Abra um projeto e clique em Criar avaliação.'}
            acao={filtrando && <Botao variante="secundario" onClick={limpar}>Limpar filtros</Botao>} />
        ) : (
          <div aria-busy={q.isFetching}>
            <table className="hidden w-full text-[14px] md:table">
              <caption className="sr-only">Lista de avaliações</caption>
              <thead className="bg-cinza-50 text-cinza-600">
                <tr>
                  <CabecalhoOrdenavel campo="projetoNome" rotulo="Projeto" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="status" rotulo="Status" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <th scope="col" className="hidden px-4 py-2.5 text-left font-medium lg:table-cell">Arquivos</th>
                  <CabecalhoOrdenavel campo="avaliador" rotulo="Avaliador" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="notaFinal" rotulo="Nota" alinhar="right" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <CabecalhoOrdenavel campo="atualizadoEm" rotulo="Atualizada" ordem={f.ordem} aoOrdenar={(o) => definir({ ordem: o })} />
                  <th scope="col" className="px-4 py-2.5"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {q.data.itens.map((a) => (
                  <tr key={a.id} className="border-t border-cinza-200 hover:bg-petroleo-50/40">
                    <td className="px-4 py-3">
                      <Link to="/projetos/$id" params={{ id: a.projetoId }} className="font-semibold hover:text-petroleo-700 hover:underline">{a.projetoNome}</Link>
                      {(a.estudante || a.anoEscolar) && <div className="text-[13px] text-cinza-600">{[a.estudante, a.anoEscolar && anoTexto(a.anoEscolar)].filter(Boolean).join(' · ')}</div>}
                    </td>
                    <td className="px-4 py-3"><Selo tom={statusAvaliacao[a.status].tom}>{statusAvaliacao[a.status].rotulo}</Selo>{a.revisadoHumanamente && <div className="mt-1 text-[12px] text-sucesso-700">Revisada por pessoa</div>}</td>
                    <td className="hidden px-4 py-3 text-cinza-700 lg:table-cell">{a.arquivos}</td>
                    <td className="px-4 py-3 text-cinza-700">{a.avaliador}</td>
                    <td className="num px-4 py-3 text-right text-[16px] font-semibold">{a.notaFinal !== null ? fmtPontos(a.notaFinal) : <span className="text-cinza-400">—</span>}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-cinza-600">{dataCurta(a.atualizadoEm)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link to="/avaliacoes/$id/revisar" params={{ id: a.id }} className="font-medium text-petroleo-700 hover:underline">{a.status === 'em_avaliacao' ? 'Corrigir' : 'Revisar'}<span className="sr-only"> {a.projetoNome}</span></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-cinza-200 md:hidden">
              {q.data.itens.map((a) => (
                <li key={a.id}>
                  <Link to="/avaliacoes/$id/revisar" params={{ id: a.id }} className="flex items-start justify-between gap-3 px-4 py-3.5 active:bg-petroleo-50">
                    <span className="min-w-0">
                      <span className="block font-semibold">{a.projetoNome}</span>
                      <span className="block text-[13px] text-cinza-600">{[a.estudante, a.avaliador].filter(Boolean).join(' · ')}</span>
                      <Selo className="mt-2" tom={statusAvaliacao[a.status].tom}>{statusAvaliacao[a.status].rotulo}</Selo>
                    </span>
                    <span className="num shrink-0 text-xl font-semibold">{a.notaFinal !== null ? fmtPontos(a.notaFinal) : <span className="text-cinza-400">—</span>}</span>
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
