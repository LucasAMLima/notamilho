import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate, useParams } from '@tanstack/react-router'
import { AlertTriangle, Check, ChevronLeft, ChevronRight, ExternalLink, History, Keyboard, Lightbulb, Sparkles } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { DESEMPATE_MAXIMO, calcularNota, criterioCompleto, fmtPontos, obrigatoriosFaltando, pontosDoCriterio, sugerirNivel } from '@/lib/nota'
import { dataHora, statusProjeto, subcategorias, tipos } from '@/lib/rotulos'
import { useSessao } from '@/lib/sessao'
import type { Criterio, NotaCriterio, Projeto } from '@/lib/types'
import { AreaTexto, Botao, Caixa, Cabecalho, Campo, Cartao, Dialogo, Entrada, Erro, EsqueletoLista, Selo, classeBotao, cx, useTitulo } from '@/components/ui'
import { AnaliseSb3 } from './ProjetoDetalhe'
import { hrefSeguro } from '@/lib/seguranca'

const CONCLUSAO = '__conclusao'
const chaveRascunho = (id: string) => `notamilho:rascunho:${id}`

interface Rascunho { notas: NotaCriterio[]; resumo: string; situacao: api.Situacao; observacao: string; em: string }

export function Revisar() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['avaliacao', id], queryFn: () => api.obterAvaliacao(id) })
  useTitulo(q.data ? `Revisar: ${q.data.projeto.nomeProjeto}` : 'Revisar avaliação')
  if (q.isPending) return <EsqueletoLista linhas={10} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  return <Editor key={`${id}-${q.data.avaliacao.atualizadoEm}`} dados={q.data} />
}

function lerRascunho(id: string, depoisDe: string): Rascunho | null {
  try {
    const r = JSON.parse(localStorage.getItem(chaveRascunho(id)) ?? 'null') as Rascunho | null
    // O rascunho vem do armazenamento do navegador: confere a forma antes de usar.
    const ok = !!r && typeof r === 'object' && Array.isArray(r.notas) && typeof r.resumo === 'string' && typeof r.observacao === 'string' && typeof r.em === 'string'
      && ['aguardando_revisao', 'revisado', 'rejeitado'].includes(r.situacao)
    return ok && r!.em > depoisDe ? r : null
  } catch { return null }
}

const ATALHOS: [string, string][] = [
  ['N ou →', 'Próximo critério'], ['P ou ←', 'Critério anterior'], ['1 a 4', 'Escolher o nível (do menor ao maior)'],
  ['S', 'Usar a sugestão de nível'], ['Ctrl/⌘ + S', 'Salvar revisão'], ['Ctrl/⌘ + Enter', 'Salvar e ir para a próxima'], ['?', 'Mostrar estes atalhos'],
]

function Editor({ dados }: { dados: Awaited<ReturnType<typeof api.obterAvaliacao>> }) {
  const { avaliacao: av, projeto, rubrica } = dados
  const { pode } = useSessao()
  const somenteLeitura = !pode('admin', 'avaliador')
  const qc = useQueryClient()
  const navegar = useNavigate()
  const criterios = useMemo(() => [...rubrica.criterios].sort((a, b) => Number(a.desempate) - Number(b.desempate) || a.ordem - b.ordem), [rubrica])

  // N4: rascunho local mais novo que a última gravação é restaurado
  const [rascunho] = useState(() => (somenteLeitura ? null : lerRascunho(av.id, av.atualizadoEm)))
  const base = (): NotaCriterio[] => criterios.map((c) => av.notas.find((n) => n.criterioId === c.id) ?? { criterioId: c.id, nivelId: null, itensMarcados: [], zerado: false, notaLivre: null, justificativa: '' })
  const [notas, setNotas] = useState<NotaCriterio[]>(() => rascunho?.notas ?? base())
  const [resumo, setResumo] = useState(rascunho?.resumo ?? av.resumo)
  const [situacao, setSituacao] = useState<api.Situacao>(rascunho?.situacao ?? (av.status === 'revisado' || av.status === 'rejeitado' ? av.status : 'aguardando_revisao'))
  const [observacao, setObservacao] = useState(rascunho?.observacao ?? '')
  const [atual, setAtual] = useState(criterios[0]?.id ?? CONCLUSAO)
  const [sujo, setSujo] = useState(Boolean(rascunho))
  const [ajuda, setAjuda] = useState(false)
  const saindo = useRef(false)

  useEffect(() => {
    if (!sujo || somenteLeitura) return
    const t = setTimeout(() => {
      try { localStorage.setItem(chaveRascunho(av.id), JSON.stringify({ notas, resumo, situacao, observacao, em: new Date().toISOString() } satisfies Rascunho)) } catch { /* sem storage */ }
    }, 400)
    return () => clearTimeout(t)
  }, [notas, resumo, situacao, observacao, sujo, somenteLeitura, av.id])
  const descartarRascunho = () => {
    try { localStorage.removeItem(chaveRascunho(av.id)) } catch { /* ok */ }
    setNotas(base()); setResumo(av.resumo); setObservacao(''); setSujo(false)
    toast('Rascunho descartado.')
  }

  const nota = calcularNota(rubrica, notas)
  const atualizar = useCallback((cid: string, parcial: Partial<NotaCriterio>) => {
    setSujo(true)
    setNotas((ns) => ns.map((n) => (n.criterioId === cid ? { ...n, ...parcial } : n)))
  }, [])

  const ia = useMutation({
    mutationFn: () => api.avaliarComIA(av.id),
    onSuccess: (r) => { setNotas(r.notas); if (!resumo) setResumo(r.resumo); setSujo(true); qc.invalidateQueries({ queryKey: ['historico', av.id] }); toast.success('Sugestão da IA aplicada. Confira cada critério antes de salvar.') },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'A IA não respondeu.'),
  })
  const salvar = useMutation({
    mutationFn: async (proxima: boolean) => {
      const n = await api.salvarRevisao(av.id, { notas, resumo, situacao, observacao })
      try { localStorage.removeItem(chaveRascunho(av.id)) } catch { /* ok */ }
      return { n, proxima: proxima ? await api.proximaPendente(av.id) : undefined }
    },
    onSuccess: ({ n, proxima }) => {
      setSujo(false)
      qc.invalidateQueries()
      toast.success(`Avaliação salva. Nota final: ${n.total}.`)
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

  const idx = atual === CONCLUSAO ? criterios.length : criterios.findIndex((c) => c.id === atual)
  const passos = useMemo(() => [...criterios.map((c) => c.id), CONCLUSAO], [criterios])
  const ir = useCallback((d: number) => setAtual((a) => { const i = passos.indexOf(a); return passos[Math.min(passos.length - 1, Math.max(0, i + d))] }), [passos])
  const criterio = criterios.find((c) => c.id === atual)

  // N1: atalhos de teclado (ignorados enquanto se digita, exceto Ctrl/⌘)
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) && (alvo as HTMLInputElement).type !== 'checkbox' && (alvo as HTMLInputElement).type !== 'radio'
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); if (!somenteLeitura) salvar.mutate(false); return }
      if (mod && e.key === 'Enter') { e.preventDefault(); if (!somenteLeitura) salvar.mutate(true); return }
      if (digitando || mod || e.altKey || document.querySelector('[role="dialog"]')) return
      const k = e.key.toLowerCase()
      if (k === 'n' || k === 'arrowright') { e.preventDefault(); ir(1) }
      else if (k === 'p' || k === 'arrowleft') { e.preventDefault(); ir(-1) }
      else if (k === '?') { e.preventDefault(); setAjuda(true) }
      else if (criterio && !criterio.desempate && !somenteLeitura) {
        const n = notas.find((x) => x.criterioId === criterio.id)
        const niveis = [...criterio.niveis].sort((a, b) => a.pontos - b.pontos)
        if (/^[1-9]$/.test(k) && niveis[Number(k) - 1] && !n?.zerado) { e.preventDefault(); atualizar(criterio.id, { nivelId: niveis[Number(k) - 1].id }) }
        else if (k === 's') { const sug = sugerirNivel(criterio, n); if (sug) { e.preventDefault(); atualizar(criterio.id, { nivelId: sug }) } }
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [ir, criterio, notas, atualizar, somenteLeitura, salvar])

  return (
    <>
      <Cabecalho titulo={projeto.nomeProjeto}
        migalhas={[{ rotulo: 'Avaliações', para: '/avaliacoes' }, { rotulo: projeto.nomeProjeto, para: '/projetos/$id', params: { id: projeto.id } }, { rotulo: 'Revisar' }]}
        subtitulo={<span className="flex flex-wrap items-center gap-2">
          <span>{projeto.nomeEstudante}</span><span aria-hidden>·</span>
          <Selo tom={statusProjeto[av.status].tom}>{statusProjeto[av.status].rotulo}</Selo>
          <Selo ponto={false}>{tipos[projeto.tipo]} · {subcategorias[projeto.subcategoria]}</Selo>
          <Selo ponto={false}>{rubrica.nome} v{rubrica.versao}</Selo>
        </span>}
        acoes={<>
          <Botao variante="secundario" onClick={() => setAjuda(true)} aria-keyshortcuts="?"><Keyboard className="size-4" aria-hidden />Atalhos</Botao>
          <Link to="/avaliacoes/$id/historico" params={{ id: av.id }} className={classeBotao('secundario')}><History className="size-4" aria-hidden />Histórico</Link>
        </>} />

      {somenteLeitura && <p className="mb-4 rounded-md bg-info-50 px-4 py-3 text-[14px] text-info-700">Seu perfil é de visualização: você pode consultar, mas não alterar a avaliação.</p>}
      {rascunho && sujo && (
        <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-sol-100 px-4 py-3 text-[14px] text-sol-900">
          <span>Restauramos um rascunho não salvo de {dataHora(rascunho.em)}.</span>
          <Botao variante="secundario" tamanho="sm" onClick={descartarRascunho}>Descartar rascunho</Botao>
        </div>
      )}

      <nav aria-label="Critérios" className="relative -mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ol className="flex min-w-max gap-1.5">
          {criterios.map((c, i) => {
            const feito = criterioCompleto(c, notas.find((n) => n.criterioId === c.id))
            return (
              <li key={c.id}>
                <button type="button" onClick={() => setAtual(c.id)} aria-current={atual === c.id ? 'step' : undefined}
                  className={cx('flex h-10 items-center gap-1.5 rounded-md border px-3 text-[14px] transition-colors',
                    atual === c.id ? 'border-petroleo-700 bg-petroleo-700 text-white' : feito ? 'border-petroleo-200 bg-petroleo-50 text-petroleo-800 hover:border-petroleo-400' : 'border-cinza-300 bg-superficie hover:border-cinza-400')}>
                  {feito ? <Check className="size-3.5" aria-hidden /> : <span className="num text-[13px] opacity-70">{c.desempate ? 'D' : i + 1}</span>}
                  <span className="max-w-[16ch] truncate">{c.nome.replace(/^Desempate: /, 'Desempate')}</span>
                  <span className="sr-only">{feito ? '(concluído)' : '(pendente)'}</span>
                </button>
              </li>
            )
          })}
          <li>
            <button type="button" onClick={() => setAtual(CONCLUSAO)} aria-current={atual === CONCLUSAO ? 'step' : undefined}
              className={cx('flex h-10 items-center rounded-md border px-3 text-[14px] font-medium', atual === CONCLUSAO ? 'border-petroleo-700 bg-petroleo-700 text-white' : 'border-cinza-300 bg-superficie hover:border-cinza-400')}>
              Conclusão
            </button>
          </li>
        </ol>
      </nav>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section aria-labelledby="t-evidencias" className="lg:sticky lg:top-6 lg:self-start lg:max-h-[calc(100dvh-140px)] lg:overflow-y-auto">
          <h2 id="t-evidencias" className="sr-only">Evidências do projeto</h2>
          <Evidencias projeto={projeto} />
        </section>

        <section id="painel-criterio" aria-live="polite" className="scroll-mt-6">
          {criterio ? (
            <PainelCriterio c={criterio} n={notas.find((n) => n.criterioId === criterio.id)!} ro={somenteLeitura} aoMudar={(p) => atualizar(criterio.id, p)} posicao={`${idx + 1} de ${criterios.length}`} />
          ) : (
            <Cartao className="grid gap-5 p-5">
              <h2 className="text-[22px]">Conclusão</h2>
              {nota.pendentes > 0 && <p className="flex items-start gap-2 rounded-md bg-aviso-50 px-3 py-2.5 text-[14px] text-aviso-700"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{nota.pendentes} {nota.pendentes === 1 ? 'critério ainda sem nível' : 'critérios ainda sem nível'}.</p>}
              <Campo rotulo="Resumo da avaliação" dica="Aparece na exportação e para quem consultar o projeto.">
                {(p) => <AreaTexto {...p} rows={5} value={resumo} disabled={somenteLeitura} onChange={(e) => { setResumo(e.target.value); setSujo(true) }} />}
              </Campo>
              <fieldset disabled={somenteLeitura}>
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
                {(p) => <Entrada {...p} value={observacao} disabled={somenteLeitura} onChange={(e) => { setObservacao(e.target.value); setSujo(true) }} />}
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
            <p className="flex items-baseline gap-2">
              <span className="num text-[28px] font-semibold leading-none">{fmtPontos(nota.total)}</span>
              <span className="text-[13px] text-cinza-600">de <span className="num">{fmtPontos(nota.maximoTotal)}</span> = <span className="num">{fmtPontos(nota.criterios)}</span> dos critérios (máx. <span className="num">{fmtPontos(nota.maximo)}</span>) + <span className="num">{fmtPontos(nota.desempate)}</span> de desempate</span>
            </p>
            <p className="text-[13px] text-cinza-600">{nota.pendentes ? `${nota.pendentes} pendentes` : 'Todos os critérios preenchidos'} · ao salvar: {statusProjeto[situacao].rotulo.toLowerCase()}{sujo && ' · alterações não salvas (rascunho guardado)'}</p>
          </div>
          {!somenteLeitura && (
            <div className="ml-auto flex flex-wrap gap-2">
              <Botao variante="secundario" onClick={() => ia.mutate()} carregando={ia.isPending}><Sparkles className="size-4" aria-hidden />{ia.isPending ? 'Avaliando…' : 'Avaliar com IA'}</Botao>
              <Botao variante="secundario" onClick={() => salvar.mutate(false)} carregando={salvar.isPending && !salvar.variables} aria-keyshortcuts="Control+S Meta+S">Salvar</Botao>
              <Botao onClick={() => salvar.mutate(true)} carregando={salvar.isPending && salvar.variables} aria-keyshortcuts="Control+Enter Meta+Enter">Salvar e próxima<ChevronRight className="size-4" aria-hidden /></Botao>
            </div>
          )}
        </div>
      </div>

      <Dialogo aberto={ajuda} aoMudar={setAjuda} titulo="Atalhos de teclado" descricao="Funcionam quando o cursor não está num campo de texto. Ctrl/⌘ funciona em qualquer lugar.">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-5 gap-y-2.5">
          {ATALHOS.map(([t, d]) => <div key={t} className="contents"><dt><kbd className="rounded border border-cinza-300 bg-cinza-50 px-2 py-0.5 font-sans text-[13px] font-semibold">{t}</kbd></dt><dd>{d}</dd></div>)}
        </dl>
      </Dialogo>
      <Dialogo aberto={bloqueio.status === 'blocked'} aoMudar={(v) => !v && bloqueio.reset?.()} titulo="Sair sem salvar?"
        descricao="Suas alterações continuam guardadas como rascunho neste navegador e voltam quando você abrir esta avaliação de novo."
        rodape={<>
          <Botao variante="secundario" onClick={() => bloqueio.reset?.()}>Continuar revisando</Botao>
          <Botao onClick={() => bloqueio.proceed?.()}>Sair e manter rascunho</Botao>
        </>} />
    </>
  )
}

function Evidencias({ projeto }: { projeto: Projeto }) {
  if (projeto.tipo === 'scratch' && projeto.sb3Evidencias) return <AnaliseSb3 ev={projeto.sb3Evidencias} compacto />
  return (
    <Cartao className="p-5">
      <h3 className="mb-2 font-sans text-[15px] font-semibold">{projeto.tipo === 'github' ? 'Repositório do estudante' : 'Arquivo'}</h3>
      {projeto.tipo === 'github' && !hrefSeguro(projeto.linkProjeto)
        ? <p className="break-all text-cinza-600">{projeto.linkProjeto || '—'} (link inválido, não aberto)</p>
        : projeto.tipo === 'github'
        ? <a href={hrefSeguro(projeto.linkProjeto)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 break-all font-medium text-petroleo-700 hover:underline">{projeto.linkProjeto}<ExternalLink className="size-4 shrink-0" aria-hidden /><span className="sr-only">(abre em nova aba)</span></a>
        : <p className="text-cinza-600">Sem análise do arquivo. Reanalise na página do projeto.</p>}
      <p className="mt-3 text-[14px] text-cinza-600">Abra o projeto em outra aba e confira os itens de cada critério.</p>
    </Cartao>
  )
}

function PainelCriterio({ c, n, ro, aoMudar, posicao }: { c: Criterio; n: NotaCriterio; ro: boolean; aoMudar: (p: Partial<NotaCriterio>) => void; posicao: string }) {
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
          <p className="text-[13px] text-cinza-600">Critério {posicao}</p>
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
                      <input type="radio" name={`nivel-${c.id}`} className="sr-only" checked={n.nivelId === l.id} onChange={() => aoMudar({ nivelId: l.id })} aria-keyshortcuts={String(i + 1)} />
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
