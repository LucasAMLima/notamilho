import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Plus, ScrollText } from 'lucide-react'
import * as api from '@/lib/api'
import { Cabecalho, Cartao, Erro, Esqueleto, Selo, Vazio, classeBotao, useTitulo } from '@/components/ui'
import { NOMES_PARTE } from '@/lib/distribuicao'
import { fmtPontos, maximoDaRubrica } from '@/lib/nota'

export function Rubricas() {
  useTitulo('Rubricas')
  const q = useQuery({ queryKey: ['rubricas'], queryFn: api.listarRubricas })
  return (
    <>
      <Cabecalho titulo="Rubricas" subtitulo="Critérios, níveis e itens usados na correção."
        acoes={<Link to="/rubricas/nova" className={classeBotao('primario')}><Plus className="size-4" aria-hidden />Nova rubrica</Link>} />
      {q.isPending ? <div className="grid gap-4 md:grid-cols-2"><Esqueleto className="h-44" /><Esqueleto className="h-44" /></div>
        : q.isError ? <Cartao><Erro erro={q.error} tentarDeNovo={() => q.refetch()} /></Cartao>
        : q.data.length === 0 ? <Cartao><Vazio icone={<ScrollText className="size-6" aria-hidden />} titulo="Nenhuma rubrica" texto="Importe a rubrica oficial com IA ou crie uma do zero." /></Cartao>
        : (
          <ul className="grid gap-4 md:grid-cols-2">
            {q.data.map((r) => {
              const max = fmtPontos(maximoDaRubrica(r))
              return (
                <li key={r.id}>
                  <Cartao className="flex h-full flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-[21px]">{r.nome}</h2>
                      <Selo tom={r.ativa ? 'sucesso' : 'neutro'}>{r.ativa ? 'Ativa' : 'Inativa'}</Selo>
                    </div>
                    <p className="mt-1 flex-1 text-cinza-600">{r.descricao || 'Sem descrição.'}</p>
                    <p className="mt-2 text-[13px] text-cinza-600">{r.partes.length ? `Usada no ${r.partes.map((x) => NOMES_PARTE[x]).join(', no ')} (Configurações)` : 'Não está escolhida para nenhuma parte em Configurações.'}</p>
                    <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                      {[['Versão', r.versao], ['Critérios', r.totalCriterios], ['Máximo', max], ['Avaliações', r.emUso]].map(([k, v]) => (
                        <div key={k} className="rounded-md bg-cinza-50 py-2"><dt className="text-[12px] text-cinza-600">{k}</dt><dd className="num text-[18px] font-semibold">{v}</dd></div>
                      ))}
                    </dl>
                    <div className="mt-4 flex gap-2">
                      <Link to="/rubricas/$id" params={{ id: r.id }} className={classeBotao('secundario', 'sm')}>Abrir<span className="sr-only"> {r.nome}</span></Link>
                      {<Link to="/rubricas/$id/editar" params={{ id: r.id }} className={classeBotao('fantasma', 'sm')}>Editar<span className="sr-only"> {r.nome}</span></Link>}
                    </div>
                  </Cartao>
                </li>
              )
            })}
          </ul>
        )}
    </>
  )
}
