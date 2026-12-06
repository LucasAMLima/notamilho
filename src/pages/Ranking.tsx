import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, ListOrdered, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { ponte } from '@/lib/armazenamento'
import { fmtPontos } from '@/lib/nota'
import { anoTexto } from '@/lib/rotulos'
import { ConsoleIa, useProgressoIa } from '@/components/projeto/ConsoleIa'
import { AreaTexto, Botao, Cabecalho, Cartao, Erro, EsqueletoLista, Selecao, Selo, Vazio, cx, useTitulo } from '@/components/ui'

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado.')

export function Ranking() {
  useTitulo('Ranking')
  const [ano, setAno] = useState('')
  const q = useQuery({ queryKey: ['ranking', ano], queryFn: () => api.obterRanking({ ano }) })
  const anos = useQuery({ queryKey: ['anos'], queryFn: api.anosEscolares })

  const subtitulo = q.data
    ? `${q.data.linhas.length} ${q.data.linhas.length === 1 ? 'projeto revisado' : 'projetos revisados'}${q.data.grupos.length ? ` · ${q.data.grupos.length} ${q.data.grupos.length === 1 ? 'empate' : 'empates'}` : ''}`
    : 'Carregando…'

  return (
    <>
      <Cabecalho titulo="Ranking" subtitulo={subtitulo}
        acoes={<div className="w-56"><label htmlFor="rk-ano" className="sr-only">Ano escolar</label>
          <Selecao id="rk-ano" value={ano} onChange={(e) => setAno(e.target.value)}>
            <option value="">Todos os anos</option>
            {anos.data?.map((a) => <option key={a} value={a}>{anoTexto(a)}</option>)}
          </Selecao></div>} />
      {q.isPending ? <Cartao><EsqueletoLista /></Cartao> : q.isError ? <Cartao><Erro erro={q.error} tentarDeNovo={() => q.refetch()} /></Cartao> : q.data.linhas.length === 0 ? (
        <Cartao><Vazio titulo="Nenhum projeto revisado ainda" texto="Só entram no ranking as avaliações salvas como Revisado." /></Cartao>
      ) : (
        <div className="grid gap-3">
          {q.data.naoRevisadas > 0 && (
            <p className="rounded-md bg-cinza-50 px-4 py-2.5 text-[14px] text-cinza-700">
              {q.data.naoRevisadas} {q.data.naoRevisadas === 1 ? 'avaliação ainda não foi revisada e não entra' : 'avaliações ainda não foram revisadas e não entram'} no ranking.
            </p>
          )}
          <Cartao>
            <ol aria-label="Ranking dos projetos revisados" className="divide-y divide-cinza-200">
              {q.data.linhas.map((l) => {
                if (!l.empate) return <li key={l.avaliacaoId}><Linha l={l} /></li>
                const g = q.data.grupos.find((x) => x.id === l.empate)!
                if (g.avaliacaoIds[0] !== l.avaliacaoId) return null
                return <li key={`g${g.id}`}><GrupoEmpate grupo={g} linhas={q.data.linhas.filter((x) => x.empate === g.id)} /></li>
              })}
            </ol>
          </Cartao>
        </div>
      )}
    </>
  )
}

function Linha({ l, dentroDeEmpate = false }: { l: api.LinhaRanking; dentroDeEmpate?: boolean }) {
  return (
    <div className={cx('flex items-start gap-4 px-4 py-3', dentroDeEmpate && 'py-2.5')} data-ranking-linha={l.projetoNome}>
      <span className={cx('num w-10 shrink-0 pt-0.5 text-right text-[18px] font-semibold', l.posicao <= 3 ? 'text-petroleo-700' : 'text-cinza-500')}>{l.posicao}º</span>
      <div className="min-w-0 flex-1">
        <Link to="/projetos/$id" params={{ id: l.projetoId }} className="font-semibold hover:text-petroleo-700 hover:underline">{l.projetoNome}</Link>
        {(l.estudante || l.anoEscolar) && <div className="text-[13px] text-cinza-600">{[l.estudante, l.anoEscolar && anoTexto(l.anoEscolar)].filter(Boolean).join(' · ')}</div>}
        {l.desempate && (
          <details className="mt-1.5 text-[14px]">
            <summary className="cursor-pointer text-cinza-700"><Selo tom="destaque" className="mr-1.5">Desempatado</Selo>Critério desempate</summary>
            <p className="mt-1.5 max-w-prose text-cinza-700" data-criterio-desempate>{api.textoDoDesempate(l.desempate)}</p>
          </details>
        )}
      </div>
      <span className="num shrink-0 text-[20px] font-semibold">{fmtPontos(l.nota)}</span>
    </div>
  )
}

interface Escolha { avaliacaoId: string; criterio: string }

function GrupoEmpate({ grupo, linhas }: { grupo: api.GrupoEmpate; linhas: api.LinhaRanking[] }) {
  const qc = useQueryClient()
  const [ordem, setOrdem] = useState<Escolha[] | null>(null)
  const [sugestao, setSugestao] = useState<{ resumo: string; modelo: string } | null>(null)
  const modoIa = useQuery({ queryKey: ['ia-modo'], queryFn: () => ponte.iaModo() })
  const ia = useMutation({
    mutationFn: () => api.sugerirDesempate(grupo.avaliacaoIds),
    onSuccess: (r) => { setOrdem(r.ordem); setSugestao({ resumo: r.resumo, modelo: r.modelo }) },
    onError: (e) => toast.error(msg(e)),
  })
  const progresso = useProgressoIa(ia.isPending)
  const notas = useQuery({ queryKey: ['notas-desempate', grupo.id, grupo.avaliacaoIds], queryFn: () => api.notasDoDesempate(grupo.avaliacaoIds), enabled: !!ordem, retry: false })
  const aplicar = useMutation({
    mutationFn: () => api.aplicarDesempate(ordem!, sugestao?.modelo ?? null),
    onSuccess: () => { toast.success('Desempate aplicado. As notas e o critério de desempate foram salvos.'); setOrdem(null); setSugestao(null); qc.invalidateQueries() },
    onError: (e) => toast.error(msg(e)),
  })
  const porId = new Map(linhas.map((l) => [l.avaliacaoId, l]))
  const mover = (i: number, d: -1 | 1) => setOrdem((xs) => {
    if (!xs) return xs
    const ys = [...xs]
    ;[ys[i], ys[i + d]] = [ys[i + d], ys[i]]
    return ys
  })
  const textoDe = (i: number, t: string) => setOrdem((xs) => xs && xs.map((x, k) => (k === i ? { ...x, criterio: t } : x)))
  const faltaTexto = !!ordem?.some((o) => !o.criterio.trim())

  return (
    <section aria-label={`Empate com ${fmtPontos(grupo.nota)} pontos`} className="border-l-4 border-sol-400 bg-sol-100/40" data-grupo-empate={grupo.id}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-1 pt-3">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-sol-900"><Trophy className="size-4" aria-hidden />{linhas.length} projetos empatados com {fmtPontos(grupo.nota)} pontos</p>
        {!ordem && (
          <span className="flex flex-wrap gap-2">
            <Botao tamanho="sm" variante="secundario" onClick={() => { setSugestao(null); setOrdem(grupo.avaliacaoIds.map((avaliacaoId) => ({ avaliacaoId, criterio: '' }))) }} disabled={ia.isPending}>
              <ListOrdered className="size-4" aria-hidden />Ordenar sem IA
            </Botao>
            <Botao tamanho="sm" onClick={() => ia.mutate()} carregando={ia.isPending}><Sparkles className="size-4" aria-hidden />{ia.isPending ? 'Comparando…' : 'Desempatar com IA'}</Botao>
          </span>
        )}
      </div>
      {ia.isPending || (!ordem && progresso.length) ? (modoIa.data === 'claude-code' && <ConsoleIa className="mx-4 my-2" linhas={progresso} rodando={ia.isPending} titulo="Claude Code · Desempate" />) : null}
      {!ordem ? (
        <ol className="divide-y divide-sol-300/60">{linhas.map((l) => <li key={l.avaliacaoId}><Linha l={l} dentroDeEmpate /></li>)}</ol>
      ) : (
        <div className="grid gap-3 px-4 pb-4 pt-2">
          <p className="text-[14px] text-cinza-700">
            {sugestao ? <>Ordem sugerida pelo Claude a partir dos relatórios de correção e da rubrica.{sugestao.resumo && <> {sugestao.resumo}</>} </> : 'Coloque os projetos na ordem que você decidir. '}
            Use as setas para mudar a ordem e ajuste o critério de desempate de cada um: ele entra no relatório final. O primeiro mantém a nota; os outros ficam um pouco abaixo para não haver mais empate.
          </p>
          {notas.isError && <p className="text-[14px] font-medium text-erro-700">{msg(notas.error)}</p>}
          <ol className="grid gap-2" aria-label="Nova ordem dos empatados">
            {ordem.map((o, i) => {
              const l = porId.get(o.avaliacaoId)!
              const nova = notas.data?.[i]
              return (
                <li key={o.avaliacaoId} className="grid gap-2 rounded-md border border-cinza-200 bg-superficie p-3" data-desempate-item={l.projetoNome}>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="num w-8 text-[18px] font-semibold text-petroleo-700">{grupo.posicao + i}º</span>
                    <span className="min-w-0 flex-1 font-semibold">{l.projetoNome}</span>
                    <span className="num text-[15px]" aria-label={nova === undefined ? undefined : `Nota ${fmtPontos(grupo.nota)} passa a ${fmtPontos(nova)}`}>
                      {fmtPontos(grupo.nota)}{nova !== undefined && nova !== grupo.nota && <> → <strong>{fmtPontos(nova)}</strong></>}
                    </span>
                    <span className="flex gap-1">
                      <Botao tamanho="sm" variante="secundario" aria-label={`Subir ${l.projetoNome}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp className="size-4" aria-hidden /></Botao>
                      <Botao tamanho="sm" variante="secundario" aria-label={`Descer ${l.projetoNome}`} disabled={i === ordem.length - 1} onClick={() => mover(i, 1)}><ArrowDown className="size-4" aria-hidden /></Botao>
                    </span>
                  </div>
                  <label className="sr-only" htmlFor={`crit-${o.avaliacaoId}`}>Critério desempate de {l.projetoNome}</label>
                  <AreaTexto id={`crit-${o.avaliacaoId}`} rows={2} placeholder="Critério desempate: por que este projeto ficou nesta posição em relação aos outros empatados" value={o.criterio} onChange={(e) => textoDe(i, e.target.value)} />
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {faltaTexto && <span className="mr-auto text-[13px] text-aviso-700">Escreva o critério de desempate de todos os projetos.</span>}
            <Botao variante="secundario" onClick={() => { setOrdem(null); setSugestao(null) }} disabled={aplicar.isPending}>Cancelar</Botao>
            <Botao onClick={() => aplicar.mutate()} carregando={aplicar.isPending} disabled={faltaTexto || !notas.data}>Aplicar desempate</Botao>
          </div>
        </div>
      )}
    </section>
  )
}
