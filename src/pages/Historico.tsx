import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { Ban, Bot, FilePlus2, Trophy, UserCheck } from 'lucide-react'
import { useState } from 'react'
import * as api from '@/lib/api'
import { dataHora } from '@/lib/rotulos'
import { NOMES_PARTE } from '@/lib/distribuicao'
import type { AcaoHistorico } from '@/lib/types'
import { Cabecalho, Cartao, Erro, EsqueletoLista, Vazio, classeBotao, cx, useTitulo } from '@/components/ui'
import { fmtPontos } from '@/lib/nota'

const acoes: Record<AcaoHistorico, { rotulo: string; icone: typeof Bot; cor: string }> = {
  criada: { rotulo: 'Avaliação criada', icone: FilePlus2, cor: 'bg-cinza-100 text-cinza-700' },
  ia: { rotulo: 'Correção pela IA', icone: Bot, cor: 'bg-info-50 text-info-700' },
  revisao_manual: { rotulo: 'Revisão manual', icone: UserCheck, cor: 'bg-sucesso-50 text-sucesso-700' },
  rejeitada: { rotulo: 'Rejeitada pelos arquivos', icone: Ban, cor: 'bg-erro-50 text-erro-700' },
  desempate: { rotulo: 'Desempate no ranking', icone: Trophy, cor: 'bg-sol-100 text-sol-900' },
}

export function Historico() {
  const { id } = useParams({ strict: false }) as { id: string }
  const av = useQuery({ queryKey: ['avaliacao', id], queryFn: () => api.obterAvaliacao(id) })
  const h = useQuery({ queryKey: ['historico', id], queryFn: () => api.historicoDaAvaliacao(id) })
  const [tipo, setTipo] = useState<AcaoHistorico | ''>('')
  useTitulo('Histórico da avaliação')
  const nome = av.data?.projeto.nomeProjeto ?? '…'
  const itens = h.data?.filter((x) => !tipo || x.acao === tipo) ?? []

  return (
    <>
      <Cabecalho titulo="Histórico da avaliação" subtitulo={nome}
        migalhas={[{ rotulo: 'Avaliações', para: '/avaliacoes' }, ...(av.data ? [{ rotulo: nome, para: '/projetos/$id', params: { id: av.data.projeto.id } }] : []), { rotulo: 'Histórico' }]}
        acoes={<Link to="/avaliacoes/$id/revisar" params={{ id }} className={classeBotao('primario')}>Abrir revisão</Link>} />
      <div role="group" aria-label="Filtrar por tipo" className="mb-4 flex flex-wrap gap-2">
        {([['', 'Tudo'], ['ia', 'IA'], ['revisao_manual', 'Revisões manuais'], ['desempate', 'Desempates'], ['rejeitada', 'Rejeições'], ['criada', 'Criação']] as const).map(([k, r]) => (
          <button key={k} type="button" aria-pressed={tipo === k} onClick={() => setTipo(k)}
            className={cx('h-9 rounded-full border px-4 text-[14px]', tipo === k ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-cinza-300 bg-superficie hover:border-cinza-400')}>{r}</button>
        ))}
      </div>
      <Cartao>
        {h.isPending ? <EsqueletoLista /> : h.isError ? <Erro erro={h.error} tentarDeNovo={() => h.refetch()} /> : itens.length === 0 ? <Vazio titulo="Nada registrado" texto="Não há ações deste tipo nesta avaliação." /> : (
          <ol className="relative px-5 py-4">
            {itens.map((x, i) => {
              const A = acoes[x.acao]
              return (
                <li key={x.id} className="relative flex gap-4 pb-6 last:pb-0">
                  {i < itens.length - 1 && <span className="absolute left-[19px] top-10 h-[calc(100%-40px)] w-px bg-cinza-200" aria-hidden />}
                  <span className={cx('grid size-10 shrink-0 place-items-center rounded-full', A.cor)}><A.icone className="size-5" aria-hidden /></span>
                  <div className="min-w-0 pt-1">
                    <p className="font-semibold">{A.rotulo}{x.parte && ` · ${NOMES_PARTE[x.parte]}`}{x.nota !== null && x.acao !== 'ia' && <> · nota final <span className="num">{fmtPontos(x.nota)}</span></>}</p>
                    <p className="text-[14px] text-cinza-600"><time dateTime={x.em}>{dataHora(x.em)}</time> · {x.usuario}{x.modelo && ` · modelo ${x.modelo}`}</p>
                    {x.observacao && <p className="mt-1 text-[15px]">{x.observacao}</p>}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Cartao>
    </>
  )
}
