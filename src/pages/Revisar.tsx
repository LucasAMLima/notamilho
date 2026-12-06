import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate, useParams } from '@tanstack/react-router'
import { AlertTriangle, Check, ChevronLeft, ChevronRight, History, Keyboard, Lightbulb, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { ponte } from '@/lib/armazenamento'
import { NA_PARTE, NOMES_CURTOS, NOMES_PARTE, PARTES_COM_IA, calcularNotaFinal } from '@/lib/distribuicao'
import { DESEMPATE_MAXIMO, criterioCompleto, fmtPontos, obrigatoriosFaltando, pontosDoCriterio, sugerirNivel } from '@/lib/nota'
import { dataHora, statusProjeto } from '@/lib/rotulos'
import type { Criterio, NotaCriterio, Parte } from '@/lib/types'
import { AreaTexto, Botao, Caixa, Cabecalho, Campo, Cartao, Dialogo, Entrada, Erro, EsqueletoLista, Selo, classeBotao, cx, useTitulo } from '@/components/ui'
import { ArquivosDoProjeto } from '@/components/projeto/Arquivos'
import { ConsoleIa, useProgressoIa } from '@/components/projeto/ConsoleIa'

const CONCLUSAO = '__conclusao'
const chaveRascunho = (id: string) => `ideathon:rascunho:${id}`
type NotasPorParte = Partial<Record<Parte, NotaCriterio[]>>

interface Rascunho { partes: NotasPorParte; resumo: string; situacao: api.Situacao; observacao: string; em: string }

export function Revisar() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['avaliacao', id], queryFn: () => api.obterAvaliacao(id) })
  useTitulo(q.data ? `Revisar: ${q.data.projeto.nomeProjeto}` : 'Revisar avaliação')
  if (q.isPending) return <EsqueletoLista linhas={10} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  if (q.data.motivo) return <SemCorrecao projeto={q.data.projeto} motivo={q.data.motivo} />
  return <Editor key={`${id}-${q.data.avaliacao.atualizadoEm}`} dados={q.data} />
}

/** Projeto numa combinação de arquivos que não vale nota (um arquivo só, nenhum, ou PDF e PPT juntos). */
function SemCorrecao({ projeto, motivo }: { projeto: { id: string; nomeProjeto: string }; motivo: string }) {
  return (
    <>
      <Cabecalho titulo="Revisar avaliação" subtitulo={projeto.nomeProjeto}
        migalhas={[{ rotulo: 'Avaliações', para: '/avaliacoes' }, { rotulo: projeto.nomeProjeto, para: '/projetos/$id', params: { id: projeto.id } }, { rotulo: 'Revisar' }]} />
      <Cartao className="flex flex-col items-start gap-3 p-6">
        <p role="alert" className="flex items-start gap-2 text-[15px] text-erro-700"><AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />{motivo}</p>
        <p className="text-[14px] text-cinza-700">Só PDF + vídeo ou PPT + vídeo podem ser corrigidos. Ao completar os arquivos, a avaliação volta para correção.</p>
        <Link to="/projetos/$id/editar" params={{ id: projeto.id }} className={classeBotao('primario')}>Editar arquivos do projeto</Link>
      </Cartao>
    </>
  )
}

function lerRascunho(id: string, depoisDe: string, partes: Parte[]): Rascunho | null {
  try {
    const r = JSON.parse(localStorage.getItem(chaveRascunho(id)) ?? 'null') as Rascunho | null
    // O rascunho vem do armazenamento local: confere a forma antes de usar.
    const ok = !!r && typeof r === 'object' && !!r.partes && typeof r.partes === 'object'
      && partes.every((p) => Array.isArray(r.partes[p])) && Object.keys(r.partes).every((k) => partes.includes(k as Parte))
      && typeof r.resumo === 'string' && typeof r.observacao === 'string' && typeof r.em === 'string'
      && ['aguardando_revisao', 'revisado', 'rejeitado'].includes(r.situacao)
    return ok && r!.em > depoisDe ? r : null
  } catch { return null }
}

const ATALHOS: [string, string][] = [
  ['N ou →', 'Próximo critério'], ['P ou ←', 'Critério anterior'], ['1 a 4', 'Escolher o nível (do menor ao maior)'],
  ['S', 'Usar a sugestão de nível'], ['Ctrl + S', 'Salvar revisão'], ['Ctrl + Enter', 'Salvar e ir para a próxima'], ['?', 'Mostrar estes atalhos'],
]

const passo = (parte: Parte, criterioId: string) => `${parte}:${criterioId}`

function Editor({ dados }: { dados: Awaited<ReturnType<typeof api.obterAvaliacao>> }) {
  const { avaliacao: av, projeto, pontos } = dados
  const qc = useQueryClient()
  const navegar = useNavigate()
  const partes = useMemo(() => dados.partes.map((p) => ({
    ...p, criterios: [...p.rubrica.criterios].sort((a, b) => Number(a.desempate) - Number(b.desempate) || a.ordem - b.ordem),
  })), [dados.partes])
  const nomesPartes = partes.map((p) => p.parte)

  // Rascunho local mais novo que a última gravação é restaurado
  const [rascunho] = useState(() => lerRascunho(av.id, av.atualizadoEm, nomesPartes))
  const base = (): NotasPorParte => Object.fromEntries(partes.map((p) => [p.parte, p.criterios.map((c) => p.notas.find((n) => n.criterioId === c.id)
    ?? { criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' })]))
  const [notas, setNotas] = useState<NotasPorParte>(() => rascunho?.partes ?? base())
  const [resumo, setResumo] = useState(rascunho?.resumo ?? av.resumo)
  const [situacao, setSituacao] = useState<api.Situacao>(rascunho?.situacao ?? (av.status === 'revisado' || av.status === 'rejeitado' ? av.status : 'aguardando_revisao'))
  const [observacao, setObservacao] = useState(rascunho?.observacao ?? '')
  const passos = useMemo(() => [...partes.flatMap((p) => p.criterios.map((c) => passo(p.parte, c.id))), CONCLUSAO], [partes])
  const [atual, setAtual] = useState(passos[0])
  const [sujo, setSujo] = useState(Boolean(rascunho))
  const [ajuda, setAjuda] = useState(false)
  const saindo = useRef(false)

  useEffect(() => {
    if (!sujo) return
    const t = setTimeout(() => {
      try { localStorage.setItem(chaveRascunho(av.id), JSON.stringify({ partes: notas, resumo, situacao, observacao, em: new Date().toISOString() } satisfies Rascunho)) } catch { /* sem storage */ }
    }, 400)
    return () => clearTimeout(t)
  }, [notas, resumo, situacao, observacao, sujo, av.id])
  const descartarRascunho = () => {
    try { localStorage.removeItem(chaveRascunho(av.id)) } catch { /* ok */ }
    setNotas(base()); setResumo(av.resumo); setObservacao(''); setSujo(false)
    toast('Rascunho descartado.')
  }

  const nota = calcularNotaFinal(partes.map((p) => ({ parte: p.parte, rubrica: p.rubrica, notas: notas[p.parte] ?? [] })), pontos)
  /** O desempate do ranking continua valendo se a nota da rubrica e a situação "Revisado" não mudarem. */
  const desempateValido = !!av.desempate && situacao === 'revisado' && Math.abs(av.desempate.notaBase - nota.total) < 0.001
  const atualizar = useCallback((parte: Parte, cid: string, parcial: Partial<NotaCriterio>) => {
    setSujo(true)
    setNotas((ns) => ({ ...ns, [parte]: (ns[parte] ?? []).map((n) => (n.criterioId === cid ? { ...n, ...parcial } : n)) }))
  }, [])

  const [parteAtualId, criterioAtualId] = atual === CONCLUSAO ? [null, null] : (atual.split(':') as [Parte, string])
  const parteAtual = partes.find((p) => p.parte === parteAtualId) ?? null
  const criterio = parteAtual?.criterios.find((c) => c.id === criterioAtualId)
  const notaAtual = criterio && parteAtual ? notas[parteAtual.parte]?.find((n) => n.criterioId === criterio.id) : undefined

  const ia = useMutation({
    mutationFn: (parte: Parte) => api.avaliarComIA(av.id, parte),
    onSuccess: (r, parte) => {
      setNotas((ns) => ({ ...ns, [parte]: r.notas }))
      if (r.resumo) setResumo((atual) => (atual.trim() ? `${atual.trim()}\n\n${NOMES_PARTE[parte]}: ${r.resumo}` : `${NOMES_PARTE[parte]}: ${r.resumo}`))
      setSujo(true)
      qc.invalidateQueries({ queryKey: ['historico', av.id] })
      toast.success(`Sugestão da IA aplicada ${NA_PARTE[parte]}. Confira cada critério antes de salvar.`)
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'A IA não respondeu.'),
  })
  const progresso = useProgressoIa(ia.isPending)
  const [consoleParte, setConsoleParte] = useState<Parte | null>(null)
  const modoIa = useQuery({ queryKey: ['ia-modo'], queryFn: () => ponte.iaModo() })
  const salvar = useMutation({
    mutationFn: async (proxima: boolean) => {
      const n = await api.salvarRevisao(av.id, { partes: notas, resumo, situacao, observacao })
      try { localStorage.removeItem(chaveRascunho(av.id)) } catch { /* ok */ }
      return { n, proxima: proxima ? await api.proximaPendente(av.id) : undefined }
    },
    onSuccess: ({ n, proxima }) => {
      setSujo(false)
      qc.invalidateQueries()
      toast.success(`Avaliação salva. Nota final: ${fmtPontos(n.total)}.`)
      if (proxima === null) toast('Não há mais avaliações para corrigir.')
      if (proxima) { saindo.current = true; navegar({ to: '/avaliacoes/$id/revisar', params: { id: proxima } }) }
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'),
  })

  const bloqueio = useBlocker({ shouldBlockFn: () => sujo && !saindo.current, withResolver: true, enableBeforeUnload: () => sujo })
  const montado = useRef(false)
  useEffect(() => {
    if (!montado.current) { montado.current = true; return }
    document.getElementById('painel-criterio')?.scrollIntoView({ block: 'nearest' })
  }, [atual])

  const idx = passos.indexOf(atual)
  const ir = useCallback((d: number) => setAtual((a) => { const i = passos.indexOf(a); return passos[Math.min(passos.length - 1, Math.max(0, i + d))] }), [passos])

  // Atalhos de teclado (ignorados enquanto se digita, exceto Ctrl/⌘)
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) && (alvo as HTMLInputElement).type !== 'checkbox' && (alvo as HTMLInputElement).type !== 'radio'
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); salvar.mutate(false); return }
      if (mod && e.key === 'Enter') { e.preventDefault(); salvar.mutate(true); return }
      if (digitando || mod || e.altKey || document.querySelector('[role="dialog"]')) return
      const k = e.key.toLowerCase()
      if (k === 'n' || k === 'arrowright') { e.preventDefault(); ir(1) }
      else if (k === 'p' || k === 'arrowleft') { e.preventDefault(); ir(-1) }
      else if (k === '?') { e.preventDefault(); setAjuda(true) }
      else if (criterio && parteAtual && !criterio.desempate) {
        const niveis = [...criterio.niveis].sort((a, b) => a.pontos - b.pontos)
        if (/^[1-9]$/.test(k) && niveis[Number(k) - 1] && !notaAtual?.zerado) { e.preventDefault(); atualizar(parteAtual.parte, criterio.id, { nivelId: niveis[Number(k) - 1].id }) }
        else if (k === 's') { const sug = sugerirNivel(criterio, notaAtual); if (sug) { e.preventDefault(); atualizar(parteAtual.parte, criterio.id, { nivelId: sug }) } }
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [ir, criterio, parteAtual, notaAtual, atualizar, salvar])

  const porParte = Object.fromEntries(nota.porParte.map((x) => [x.parte, x])) as Partial<Record<Parte, (typeof nota.porParte)[number]>>

  return (
    <>
      <Cabecalho titulo={projeto.nomeProjeto}
        migalhas={[{ rotulo: 'Avaliações', para: '/avaliacoes' }, { rotulo: projeto.nomeProjeto, para: '/projetos/$id', params: { id: projeto.id } }, { rotulo: 'Revisar' }]}
        subtitulo={<span className="flex flex-wrap items-center gap-2">
          {projeto.nomeEstudante && <><span>{projeto.nomeEstudante}</span><span aria-hidden>·</span></>}
          <Selo tom={statusProjeto[av.status].tom}>{statusProjeto[av.status].rotulo}</Selo>
          <Selo ponto={false}>{av.arquivos}</Selo>
        </span>}
        acoes={<>
          <Botao variante="secundario" onClick={() => setAjuda(true)} aria-keyshortcuts="?"><Keyboard className="size-4" aria-hidden />Atalhos</Botao>
          <Link to="/avaliacoes/$id/historico" params={{ id: av.id }} className={classeBotao('secundario')}><History className="size-4" aria-hidden />Histórico</Link>
        </>} />

      {rascunho && sujo && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-sol-100 px-4 py-3 text-[14px] text-sol-900">
          <span>Restauramos um rascunho não salvo de {dataHora(rascunho.em)}.</span>
          <Botao variante="secundario" tamanho="sm" onClick={descartarRascunho}>Descartar rascunho</Botao>
        </div>
      )}

      <nav aria-label="Partes e critérios" className="relative -mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ol className="flex min-w-max items-center gap-1.5">
          {partes.map((p) => (
            <li key={p.parte} className="flex items-center gap-1.5">
              <span className={cx('rounded px-2 py-1 text-[13px] font-semibold', parteAtualId === p.parte ? 'bg-petroleo-100 text-petroleo-900' : 'text-cinza-600')}>
                {NOMES_CURTOS[p.parte]} <span className="num font-normal">({fmtPontos(porParte[p.parte]?.pontos ?? 0)}/{fmtPontos(pontos[p.parte] ?? 0)})</span>
              </span>
              <ol className="flex gap-1">
                {p.criterios.map((c, i) => {
                  const id = passo(p.parte, c.id)
                  const feito = criterioCompleto(c, notas[p.parte]?.find((n) => n.criterioId === c.id))
                  return (
                    <li key={c.id}>
                      <button type="button" onClick={() => setAtual(id)} aria-current={atual === id ? 'step' : undefined} title={c.nome}
                        aria-label={`${NOMES_PARTE[p.parte]}, critério ${c.desempate ? 'de desempate' : i + 1}: ${c.nome}${feito ? ' (concluído)' : ' (pendente)'}`}
                        className={cx('flex h-10 min-w-10 items-center justify-center gap-1 rounded-md border px-2.5 text-[14px] transition-colors',
                          atual === id ? 'border-petroleo-700 bg-petroleo-700 text-white' : feito ? 'border-petroleo-200 bg-petroleo-50 text-petroleo-800 hover:border-petroleo-400' : 'border-cinza-300 bg-superficie hover:border-cinza-400')}>
                        {feito ? <Check className="size-3.5" aria-hidden /> : null}<span className="num text-[13px]">{c.desempate ? 'D' : i + 1}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
              <span aria-hidden className="mx-1 h-6 w-px bg-cinza-200" />
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setAtual(CONCLUSAO)} aria-current={atual === CONCLUSAO ? 'step' : undefined}
              className={cx('flex h-10 items-center rounded-md border px-3 text-[14px] font-medium', atual === CONCLUSAO ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-cinza-300 bg-superficie hover:border-cinza-400')}>
              Conclusão
            </button>
          </li>
        </ol>
      </nav>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section aria-labelledby="t-arquivos" className="grid gap-4 lg:sticky lg:top-6 lg:self-start lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto">
          <Cartao className="p-4">
            <h2 id="t-arquivos" className="mb-3 font-sans text-[15px] font-semibold">Arquivos do projeto</h2>
            <ArquivosDoProjeto projeto={projeto} pontos={pontos} compacto />
          </Cartao>
          {parteAtual && (
            <Cartao className="grid gap-3 p-4">
              <div>
                <h3 className="font-sans text-[15px] font-semibold">{NOMES_PARTE[parteAtual.parte]}</h3>
                <p className="text-[14px] text-cinza-600">
                  Vale <span className="num">{fmtPontos(pontos[parteAtual.parte] ?? 0)}</span> pontos neste projeto. Rubrica: {parteAtual.rubrica.nome}
                  {' '}(<span className="num">{fmtPontos(porParte[parteAtual.parte]?.rubricaTotal ?? 0)}</span> de <span className="num">{fmtPontos(porParte[parteAtual.parte]?.rubricaMaximo ?? 0)}</span> na rubrica).
                </p>
              </div>
              {PARTES_COM_IA.includes(parteAtual.parte) ? (
                <Botao variante="secundario" onClick={() => { setConsoleParte(parteAtual.parte); ia.mutate(parteAtual.parte) }} carregando={ia.isPending && ia.variables === parteAtual.parte} disabled={ia.isPending}>
                  <Sparkles className="size-4" aria-hidden />{ia.isPending && ia.variables === parteAtual.parte ? 'Avaliando…' : `Avaliar ${NOMES_CURTOS[parteAtual.parte]} com IA`}
                </Botao>
              ) : null}
              {consoleParte === parteAtual.parte && (parteAtual.parte === 'video' || modoIa.data === 'claude-code') && (
                <ConsoleIa linhas={progresso} rodando={ia.isPending} titulo={parteAtual.parte === 'video' ? 'Gemini · Vídeo' : `Claude Code · ${NOMES_CURTOS[parteAtual.parte]}`} />
              )}
              {parteAtual.parte === 'video' && (
                <p className="rounded-md bg-cinza-50 px-3 py-2 text-[14px] text-cinza-700">A IA (Gemini) assiste ao vídeo e sugere o nível de cada critério, com os momentos do vídeo que usou como evidência. Abra o vídeo acima para conferir esses momentos antes de salvar.</p>
              )}
            </Cartao>
          )}
        </section>

        <section id="painel-criterio" aria-live="polite" className="scroll-mt-6">
          {criterio && parteAtual && notaAtual ? (
            <PainelCriterio key={atual} c={criterio} n={notaAtual} parte={parteAtual.parte} aoMudar={(p) => atualizar(parteAtual.parte, criterio.id, p)}
              posicao={`${parteAtual.criterios.indexOf(criterio) + 1} de ${parteAtual.criterios.length}`} />
          ) : (
            <Cartao className="grid gap-5 p-5">
              <h2 className="text-[22px]">Conclusão</h2>
              <table className="w-full text-[15px]">
                <caption className="sr-only">Nota por parte</caption>
                <thead className="text-left text-[13px] text-cinza-600"><tr><th className="py-1 font-medium">Parte</th><th className="py-1 text-right font-medium">Na rubrica</th><th className="py-1 text-right font-medium">Pontos</th></tr></thead>
                <tbody>
                  {nota.porParte.map((x) => (
                    <tr key={x.parte} className="border-t border-cinza-200">
                      <td className="py-2">{NOMES_PARTE[x.parte]}{x.pendentes > 0 && <span className="ml-2 text-[13px] text-aviso-700">{x.pendentes} pendente{x.pendentes > 1 ? 's' : ''}</span>}</td>
                      <td className="num py-2 text-right text-cinza-600">{fmtPontos(x.rubricaTotal)} / {fmtPontos(x.rubricaMaximo)}</td>
                      <td className="num py-2 text-right font-semibold">{fmtPontos(x.pontos)} / {fmtPontos(x.vale)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-cinza-300"><td className="py-2 font-semibold">{desempateValido ? 'Nota da rubrica' : 'Nota final'}</td><td /><td className="num py-2 text-right text-[18px] font-semibold">{fmtPontos(nota.total)} / {fmtPontos(nota.maximo)}</td></tr>
                  {desempateValido && av.desempate && (
                    <tr className="border-t border-cinza-200"><td className="py-2 font-semibold">Nota final (com desempate)</td><td /><td className="num py-2 text-right text-[18px] font-semibold">{fmtPontos(nota.total + av.desempate.ajuste)} / {fmtPontos(nota.maximo)}</td></tr>
                  )}
                </tbody>
              </table>
              {av.desempate && (
                <div className="rounded-md border border-sol-300 bg-sol-100/50 px-3 py-2.5 text-[14px]" data-criterio-desempate>
                  <h3 className="mb-1 font-sans text-[14px] font-semibold">Critério desempate</h3>
                  <p className="text-cinza-800">{api.textoDoDesempate(av.desempate)}</p>
                  {!desempateValido && <p className="mt-1.5 text-aviso-700">A nota ou a situação mudou nesta revisão: ao salvar, o desempate é desfeito e o projeto volta a ser comparado no Ranking.</p>}
                </div>
              )}
              {nota.pendentes > 0 && <p className="flex items-start gap-2 rounded-md bg-aviso-50 px-3 py-2.5 text-[14px] text-aviso-700"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{nota.pendentes} {nota.pendentes === 1 ? 'critério ainda sem nível' : 'critérios ainda sem nível'}.</p>}
              <Campo rotulo="Resumo da avaliação" dica="Aparece para quem consultar o projeto.">
                {(p) => <AreaTexto {...p} rows={6} value={resumo} onChange={(e) => { setResumo(e.target.value); setSujo(true) }} />}
              </Campo>
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-cinza-800">Situação ao salvar</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {([['aguardando_revisao', 'Aguardando revisão', 'A nota ainda precisa da conferência de uma pessoa.'], ['revisado', 'Revisado', 'Conferi todos os critérios.'], ['rejeitado', 'Rejeitado', 'O projeto não atende às regras do concurso.']] as const).map(([k, t, d]) => (
                    <label key={k} className={cx('flex cursor-pointer items-start gap-2.5 rounded-md border p-3', situacao === k ? (k === 'rejeitado' ? 'border-erro-600 bg-erro-50 ring-1 ring-erro-600' : 'border-petroleo-700 bg-petroleo-50 ring-1 ring-petroleo-700') : 'border-cinza-300 hover:border-cinza-400')}>
                      <input type="radio" name="situacao" value={k} checked={situacao === k} onChange={() => { setSituacao(k); setSujo(true) }} className="mt-1 size-4 accent-petroleo-700" />
                      <span><span className="block font-semibold">{t}</span><span className="text-[13px] text-cinza-600">{d}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <Campo rotulo="Observação para o histórico" dica="Opcional">
                {(p) => <Entrada {...p} value={observacao} onChange={(e) => { setObservacao(e.target.value); setSujo(true) }} />}
              </Campo>
            </Cartao>
          )}
          <div className="mt-4 flex justify-between gap-2">
            <Botao variante="secundario" disabled={idx === 0} onClick={() => ir(-1)} aria-keyshortcuts="P ArrowLeft"><ChevronLeft className="size-4" aria-hidden />Anterior</Botao>
            <Botao variante="secundario" disabled={idx >= passos.length - 1} onClick={() => ir(1)} aria-keyshortcuts="N ArrowRight">Próximo<ChevronRight className="size-4" aria-hidden /></Botao>
          </div>
        </section>
      </div>

      {/* Barra fixa: total sempre visível e igual ao que será salvo */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-8 border-t border-cinza-200 bg-superficie/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div aria-live="polite">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="num text-[28px] font-semibold leading-none" data-testid="nota-final">{fmtPontos(nota.total)}</span>
              <span className="text-[13px] text-cinza-600">de <span className="num">{fmtPontos(nota.maximo)}</span> = {nota.porParte.map((x) => `${NOMES_CURTOS[x.parte]} ${fmtPontos(x.pontos)}/${fmtPontos(x.vale)}`).join(' + ')}</span>
            </p>
            <p className="text-[13px] text-cinza-600">{nota.pendentes ? `${nota.pendentes} pendentes` : 'Todos os critérios preenchidos'} · ao salvar: {statusProjeto[situacao].rotulo.toLowerCase()}{sujo && ' · alterações não salvas (rascunho guardado)'}</p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Botao variante="secundario" onClick={() => salvar.mutate(false)} carregando={salvar.isPending && !salvar.variables} aria-keyshortcuts="Control+S Meta+S">Salvar</Botao>
            <Botao onClick={() => salvar.mutate(true)} carregando={salvar.isPending && salvar.variables} aria-keyshortcuts="Control+Enter Meta+Enter">Salvar e próxima<ChevronRight className="size-4" aria-hidden /></Botao>
          </div>
        </div>
      </div>

      <Dialogo aberto={ajuda} aoMudar={setAjuda} titulo="Atalhos de teclado" descricao="Funcionam quando o cursor não está num campo de texto. Ctrl funciona em qualquer lugar.">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2.5">
          {ATALHOS.map(([t, d]) => <div key={t} className="contents"><dt><kbd className="rounded border border-cinza-300 bg-cinza-50 px-2 py-0.5 font-sans text-[13px] font-semibold">{t}</kbd></dt><dd>{d}</dd></div>)}
        </dl>
      </Dialogo>
      <Dialogo aberto={bloqueio.status === 'blocked'} aoMudar={(v) => !v && bloqueio.reset?.()} titulo="Sair sem salvar?"
        descricao="Suas alterações continuam guardadas como rascunho e voltam quando você abrir esta avaliação de novo."
        rodape={<>
          <Botao variante="secundario" onClick={() => bloqueio.reset?.()}>Continuar revisando</Botao>
          <Botao onClick={() => bloqueio.proceed?.()}>Sair e manter rascunho</Botao>
        </>} />
    </>
  )
}

function PainelCriterio({ c, n, parte, aoMudar, posicao }: { c: Criterio; n: NotaCriterio; parte: Parte; aoMudar: (p: Partial<NotaCriterio>) => void; posicao: string }) {
  const ro = false
  const niveis = [...c.niveis].sort((a, b) => a.pontos - b.pontos)
  const nivel = c.niveis.find((l) => l.id === n.nivelId)
  const faltando = obrigatoriosFaltando(c, n)
  const sugestao = sugerirNivel(c, n)
  const nivelSugerido = c.niveis.find((l) => l.id === sugestao)
  const alternar = (id: string, marcar: boolean) => aoMudar({ itensMarcados: marcar ? [...n.itensMarcados, id] : n.itensMarcados.filter((x) => x !== id) })
  return (
    <Cartao className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] text-cinza-600">{NOMES_PARTE[parte]} · critério {posicao}</p>
          <h2 className="text-[22px]">{c.nome}</h2>
          {c.foco && <p className="mt-1 text-cinza-700">{c.foco}</p>}
        </div>
        <p className="shrink-0 text-right"><span className="num block text-[26px] font-semibold leading-none">{fmtPontos(pontosDoCriterio(c, n))}</span><span className="text-[12px] text-cinza-600">pontos</span></p>
      </div>

      {c.desempate ? (
        <div className="mt-5 max-w-xs">
          <Campo rotulo="Nota livre de desempate" dica={`De 0 a ${DESEMPATE_MAXIMO}. Entra no total salvo, separada dos critérios.`}>
            {(p) => <Entrada {...p} type="number" inputMode="decimal" min={0} max={DESEMPATE_MAXIMO} step={0.5} disabled={ro} value={n.notaLivre ?? ''}
              onChange={(e) => aoMudar({ notaLivre: e.target.value === '' ? null : Math.min(DESEMPATE_MAXIMO, Math.max(0, Number(e.target.value))) })} />}
          </Campo>
        </div>
      ) : (
        <>
          {c.permiteZerar && (
            <div className={cx('mt-5 rounded-md border px-4 py-3', n.zerado ? 'border-erro-600/40 bg-erro-50' : 'border-cinza-200')}>
              <Caixa rotulo="Zerar este critério" descricao={`Condição: ${c.condicaoZerar}`} checked={n.zerado} disabled={ro} onChange={(e) => aoMudar({ zerado: e.target.checked })} />
            </div>
          )}
          {c.niveis.length === 0 ? (
            <p className="mt-5 rounded-md bg-aviso-50 px-4 py-3 text-[14px] text-aviso-700">Este critério ainda não tem níveis cadastrados. Ajuste a rubrica.</p>
          ) : (
            <div className={cx(n.zerado && 'pointer-events-none opacity-45')}>
              <fieldset className="mt-5" disabled={ro || n.zerado}>
                <legend className="mb-2 text-sm font-medium text-cinza-800">Itens observados no projeto</legend>
                <div className="grid gap-3 rounded-md bg-cinza-50 p-4">
                  {niveis.filter((l) => l.itens.length).map((l) => (
                    <div key={l.id}>
                      <p className="mb-1.5 text-[13px] font-semibold text-cinza-700">{l.descricao} · <span className="num">{fmtPontos(l.pontos)}</span> pts{l.regra && <span className="font-normal"> · {l.regra}</span>}</p>
                      <div className="grid gap-1.5">
                        {l.itens.map((it) => (
                          <Caixa key={it.id} rotulo={<>{it.texto}{it.obrigatorio && <Selo tom="destaque" ponto={false} className="ml-2 align-middle">obrigatório</Selo>}</>}
                            checked={n.itensMarcados.includes(it.id)} onChange={(e) => alternar(it.id, e.target.checked)} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </fieldset>

              {nivelSugerido && (
                <div className={cx('mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md px-4 py-2.5 text-[14px]', sugestao === n.nivelId ? 'bg-sucesso-50 text-sucesso-700' : 'bg-sol-100 text-sol-900')}>
                  <span className="flex items-center gap-2"><Lightbulb className="size-4" aria-hidden />
                    {sugestao === n.nivelId ? <>O nível escolhido bate com os itens marcados.</> : <>Pelos itens marcados, a regra indica <strong>{nivelSugerido.descricao} ({fmtPontos(nivelSugerido.pontos)} pts)</strong>.</>}
                  </span>
                  {sugestao !== n.nivelId && !ro && <Botao variante="secundario" tamanho="sm" onClick={() => aoMudar({ nivelId: sugestao })} aria-keyshortcuts="S">Usar sugestão</Botao>}
                </div>
              )}

              <fieldset className="mt-5" disabled={ro || n.zerado}>
                <legend className="mb-2 text-sm font-medium text-cinza-800">Nível atingido</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {niveis.map((l, i) => (
                    <label key={l.id} className={cx('relative flex cursor-pointer flex-col rounded-md border p-3 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-petroleo-600',
                      n.nivelId === l.id ? 'border-petroleo-700 bg-petroleo-50 ring-1 ring-petroleo-700' : 'border-cinza-300 hover:border-cinza-400')}>
                      <input type="radio" name={`nivel-${parte}-${c.id}`} className="sr-only" checked={n.nivelId === l.id} onChange={() => aoMudar({ nivelId: l.id })} aria-keyshortcuts={String(i + 1)} />
                      <span className="num text-[22px] font-semibold leading-none">{fmtPontos(l.pontos)}</span>
                      <span className="mt-1 text-[14px] font-medium">{l.descricao}</span>
                      <span className="text-[12px] text-cinza-600">Nível {l.nivel} · tecla {i + 1}</span>
                      {sugestao === l.id && <span className="absolute right-2 top-2 text-sol-700" title="Sugerido"><Lightbulb className="size-4" aria-hidden /><span className="sr-only">(sugerido)</span></span>}
                    </label>
                  ))}
                </div>
              </fieldset>
              {nivel && faltando.length > 0 && (
                <p className="mt-2 flex items-start gap-2 text-[14px] text-aviso-700"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />Item obrigatório do nível {nivel.descricao} não marcado: {faltando.join(', ')}.</p>
              )}
            </div>
          )}
        </>
      )}
      <div className="mt-5">
        <Campo rotulo="Justificativa">
          {(p) => <AreaTexto {...p} rows={4} disabled={ro} value={n.justificativa} onChange={(e) => aoMudar({ justificativa: e.target.value })} />}
        </Campo>
      </div>
    </Cartao>
  )
}
