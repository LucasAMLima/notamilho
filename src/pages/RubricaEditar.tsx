import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useBlocker, useNavigate, useParams } from '@tanstack/react-router'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { NOTA_MAXIMA, fmtPontos, maximoDaRubrica, maximosIguais, niveisPadrao, redistribuirIgualmente } from '@/lib/nota'
import { useSessao } from '@/lib/sessao'
import type { Criterio, Rubrica } from '@/lib/types'
import { AreaTexto, Botao, Caixa, Cabecalho, Campo, Cartao, Confirmar, Dialogo, Entrada, Erro, EsqueletoLista, Selo, cx, useTitulo } from '@/components/ui'

const uid = () => Math.random().toString(36).slice(2, 10)

export function RubricaEditar() {
  const { id } = useParams({ strict: false }) as { id: string }
  const q = useQuery({ queryKey: ['rubrica', id], queryFn: () => api.obterRubrica(id) })
  useTitulo(q.data?.nome ?? 'Rubrica')
  if (q.isPending) return <EsqueletoLista linhas={8} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  return <Editor inicial={q.data} />
}

function Editor({ inicial }: { inicial: Rubrica }) {
  const { pode } = useSessao()
  const ro = !pode('admin')
  const qc = useQueryClient()
  const navegar = useNavigate()
  const [r, setR] = useState(inicial)
  const [sel, setSel] = useState(inicial.criterios[0]?.id ?? '')
  const [sujo, setSujo] = useState(false)
  const mudar = (f: (x: Rubrica) => Rubrica) => { setR(f); setSujo(true) }
  const mudarC = (cid: string, p: Partial<Criterio>) => mudar((x) => ({ ...x, criterios: x.criterios.map((c) => (c.id === cid ? { ...c, ...p } : c)) }))
  const ordenados = [...r.criterios].sort((a, b) => a.ordem - b.ordem)
  const c = r.criterios.find((x) => x.id === sel)
  const maximo = maximoDaRubrica(r)

  const salvar = useMutation({
    mutationFn: () => {
      const semNome = r.criterios.find((x) => !x.nome.trim())
      if (!r.nome.trim()) throw new Error('Dê um nome à rubrica.')
      if (semNome) throw new Error('Há critério sem nome.')
      return api.salvarRubrica(r)
    },
    onSuccess: () => { setSujo(false); qc.invalidateQueries(); toast.success('Rubrica salva.'); setTimeout(() => navegar({ to: '/rubricas/$id', params: { id: r.id } }), 0) },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Erro ao salvar.'),
  })
  const bloqueio = useBlocker({ shouldBlockFn: () => sujo, withResolver: true, enableBeforeUnload: () => sujo })

  function mover(cid: string, d: -1 | 1) {
    const i = ordenados.findIndex((x) => x.id === cid), j = i + d
    if (j < 0 || j >= ordenados.length) return
    const a = ordenados[i], b = ordenados[j]
    mudar((x) => ({ ...x, criterios: x.criterios.map((k) => (k.id === a.id ? { ...k, ordem: b.ordem } : k.id === b.id ? { ...k, ordem: a.ordem } : k)) }))
  }
  function novoCriterio() {
    const id = uid()
    // Começa com a parte igual que caberia a ele; "Distribuir igualmente" acerta os demais.
    const regulares = r.criterios.filter((k) => !k.desempate).length + 1
    const parte = maximosIguais(regulares, r.criterios.filter((k) => k.desempate).length).at(-1) ?? 0
    mudar((x) => ({ ...x, criterios: [...x.criterios, {
      id, nome: 'Novo critério', foco: '', peso: 1, ordem: Math.max(0, ...x.criterios.map((k) => k.ordem)) + 1, desempate: false, permiteZerar: false, condicaoZerar: '',
      niveis: niveisPadrao(parte).map((pontos, k) => ({ id: `${id}-n${k}`, nivel: k, pontos, descricao: ['Inicial', 'Básico', 'Bom', 'Pleno'][k], regra: '', itens: [] })),
    }] }))
    setSel(id)
  }

  return (
    <>
      <Cabecalho titulo={r.nome || 'Sem nome'} migalhas={[{ rotulo: 'Rubricas', para: '/rubricas' }, { rotulo: r.nome || 'Rubrica', para: '/rubricas/$id', params: { id: r.id } }, { rotulo: 'Editar' }]}
        subtitulo={<span className="flex items-center gap-2"><Selo tom={r.ativa ? 'sucesso' : 'neutro'}>{r.ativa ? 'Ativa' : 'Inativa'}</Selo>Versão {r.versao}{sujo && <span className="text-aviso-700"> · alterações não salvas</span>}</span>}
        acoes={!ro && <>
          <Confirmar titulo="Excluir rubrica?" rotuloConfirmar="Excluir rubrica" texto={<>A rubrica <strong>{r.nome}</strong> será apagada. Não dá para desfazer.</>}
            aoConfirmar={async () => { try { await api.excluirRubrica(r.id); setSujo(false); qc.invalidateQueries(); toast.success('Rubrica excluída.'); navegar({ to: '/rubricas' }) } catch (e) { toast.error(e instanceof Error ? e.message : 'Erro') } }}
            gatilho={(abrir) => <Botao variante="secundario" onClick={abrir}><Trash2 className="size-4 text-erro-700" aria-hidden />Excluir</Botao>} />
          <Botao onClick={() => salvar.mutate()} carregando={salvar.isPending} disabled={!sujo}>Salvar rubrica</Botao>
        </>} />
      {ro && <p className="mb-4 rounded-md bg-info-50 px-4 py-3 text-[14px] text-info-700">Modo leitura: só administradores editam rubricas.</p>}

      <fieldset disabled={ro} className="grid gap-5">
        <Cartao className="grid gap-4 p-5 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Campo rotulo="Nome" obrigatorio>{(p) => <Entrada {...p} value={r.nome} onChange={(e) => mudar((x) => ({ ...x, nome: e.target.value }))} />}</Campo>
          <Campo rotulo="Versão">{(p) => <Entrada {...p} value={r.versao} onChange={(e) => mudar((x) => ({ ...x, versao: e.target.value }))} />}</Campo>
          <Campo rotulo="Descrição" className="md:col-span-2">{(p) => <AreaTexto {...p} rows={2} value={r.descricao} onChange={(e) => mudar((x) => ({ ...x, descricao: e.target.value }))} />}</Campo>
          <Caixa rotulo="Rubrica ativa" descricao="Rubricas ativas aparecem como sugestão no cadastro de projetos." checked={r.ativa} onChange={(e) => mudar((x) => ({ ...x, ativa: e.target.checked }))} />
        </Cartao>

        <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Cartao className="self-start">
            <div className="flex items-center justify-between border-b border-cinza-200 px-4 py-3">
              <h2 className="font-sans text-[15px] font-semibold">Critérios</h2>
              {!ro && <Botao variante="fantasma" tamanho="sm" onClick={novoCriterio}><Plus className="size-4" aria-hidden />Adicionar</Botao>}
            </div>
            <div aria-live="polite" className={cx('grid gap-2 border-b border-cinza-200 px-4 py-3 text-[14px]', maximo > NOTA_MAXIMA ? 'bg-erro-50 text-erro-700' : maximo < NOTA_MAXIMA ? 'bg-aviso-50 text-aviso-700' : 'text-cinza-700')}>
              <p>Nota máxima: <strong className="num">{fmtPontos(maximo)}</strong> de <span className="num">{NOTA_MAXIMA}</span>
                {maximo > NOTA_MAXIMA ? ' · passa do limite, não dá para salvar' : maximo < NOTA_MAXIMA ? ' · abaixo de 100' : ''}</p>
              {!ro && maximo !== NOTA_MAXIMA && r.criterios.some((k) => !k.desempate) && (
                <Botao variante="secundario" tamanho="sm" className="justify-self-start" onClick={() => mudar((x) => ({ ...x, criterios: redistribuirIgualmente(x.criterios) }))}>Distribuir igualmente</Botao>
              )}
            </div>
            <ul className="p-2">
              {ordenados.map((k, i) => (
                <li key={k.id} className="flex items-center gap-1">
                  <button type="button" onClick={() => setSel(k.id)} aria-current={sel === k.id ? 'true' : undefined}
                    className={cx('flex min-h-11 flex-1 items-center gap-2 rounded-md px-3 py-2 text-left text-[14px]', sel === k.id ? 'bg-petroleo-50 font-semibold text-petroleo-800' : 'hover:bg-cinza-50')}>
                    <span className="num w-5 text-cinza-500">{k.desempate ? 'D' : i + 1}</span><span className="min-w-0 flex-1 truncate">{k.nome}</span>
                    {!k.desempate && k.niveis.length === 0 && <Selo tom="aviso" ponto={false}>sem níveis</Selo>}
                  </button>
                  {!ro && <>
                    <button type="button" className="grid size-9 place-items-center rounded hover:bg-cinza-100 disabled:opacity-30" disabled={i === 0} onClick={() => mover(k.id, -1)} aria-label={`Subir ${k.nome}`}><ArrowUp className="size-4" aria-hidden /></button>
                    <button type="button" className="grid size-9 place-items-center rounded hover:bg-cinza-100 disabled:opacity-30" disabled={i === ordenados.length - 1} onClick={() => mover(k.id, 1)} aria-label={`Descer ${k.nome}`}><ArrowDown className="size-4" aria-hidden /></button>
                  </>}
                </li>
              ))}
            </ul>
          </Cartao>

          {c ? <PainelCriterio key={c.id} c={c} ro={ro} mudar={(p) => mudarC(c.id, p)}
            excluir={() => { mudar((x) => ({ ...x, criterios: x.criterios.filter((k) => k.id !== c.id) })); setSel(ordenados.find((k) => k.id !== c.id)?.id ?? '') }} />
            : <Cartao className="p-8 text-center text-cinza-600">Adicione um critério para começar.</Cartao>}
        </div>
      </fieldset>

      <Dialogo aberto={bloqueio.status === 'blocked'} aoMudar={(v) => !v && bloqueio.reset?.()} titulo="Sair sem salvar?" descricao="As alterações na rubrica serão perdidas."
        rodape={<><Botao variante="secundario" onClick={() => bloqueio.reset?.()}>Continuar editando</Botao><Botao variante="perigo" onClick={() => bloqueio.proceed?.()}>Sair e descartar</Botao></>} />
    </>
  )
}

function PainelCriterio({ c, ro, mudar, excluir }: { c: Criterio; ro: boolean; mudar: (p: Partial<Criterio>) => void; excluir: () => void }) {
  const mudarNivel = (nid: string, p: Partial<Criterio['niveis'][number]>) => mudar({ niveis: c.niveis.map((l) => (l.id === nid ? { ...l, ...p } : l)) })
  return (
    <Cartao className="grid gap-5 p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[21px]">{c.nome || 'Critério sem nome'}</h2>
        {!ro && <Confirmar titulo="Excluir critério?" rotuloConfirmar="Excluir critério" texto={<>O critério <strong>{c.nome}</strong> e seus níveis saem da rubrica quando você salvar.</>}
          aoConfirmar={excluir} gatilho={(abrir) => <Botao variante="fantasma" tamanho="sm" onClick={abrir} className="text-erro-700 hover:bg-erro-50"><Trash2 className="size-4" aria-hidden />Excluir critério</Botao>} />}
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px]">
        <Campo rotulo="Nome do critério" obrigatorio>{(p) => <Entrada {...p} value={c.nome} onChange={(e) => mudar({ nome: e.target.value })} />}</Campo>
        <Campo rotulo="Peso">{(p) => <Entrada {...p} type="number" min={0} step={0.5} value={c.peso} onChange={(e) => mudar({ peso: Number(e.target.value) })} />}</Campo>
        <Campo rotulo="Foco do critério" className="sm:col-span-2">{(p) => <AreaTexto {...p} rows={2} value={c.foco} onChange={(e) => mudar({ foco: e.target.value })} />}</Campo>
      </div>
      <div className="grid gap-3 rounded-md bg-cinza-50 p-4">
        <Caixa rotulo="Critério de desempate" descricao="Recebe nota livre de 0 a 10, separada dos critérios, e entra no total de 100." checked={c.desempate} onChange={(e) => mudar({ desempate: e.target.checked })} />
        <Caixa rotulo="Permite zerar" checked={c.permiteZerar} onChange={(e) => mudar({ permiteZerar: e.target.checked })} />
        {c.permiteZerar && <Campo rotulo="Condição para zerar">{(p) => <Entrada {...p} value={c.condicaoZerar} onChange={(e) => mudar({ condicaoZerar: e.target.value })} />}</Campo>}
      </div>

      {!c.desempate && (
        <section aria-label="Níveis">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-sans text-[15px] font-semibold">Níveis</h3>
            {!ro && <Botao variante="fantasma" tamanho="sm" onClick={() => mudar({ niveis: [...c.niveis, { id: uid(), nivel: c.niveis.length, pontos: 0, descricao: `Nível ${c.niveis.length}`, regra: '', itens: [] }] })}><Plus className="size-4" aria-hidden />Nível</Botao>}
          </div>
          {c.niveis.length === 0 && <p className="rounded-md bg-aviso-50 px-4 py-3 text-[14px] text-aviso-700">Este critério não tem níveis. Sem eles, não dá para pontuar na revisão.</p>}
          <ol className="grid gap-3">
            {c.niveis.map((l) => (
              <li key={l.id} className="rounded-md border border-cinza-200 p-4">
                <div className="grid gap-3 sm:grid-cols-[80px_100px_minmax(0,1fr)_auto] sm:items-end">
                  <Campo rotulo="Nível">{(p) => <Entrada {...p} type="number" min={0} value={l.nivel} onChange={(e) => mudarNivel(l.id, { nivel: Number(e.target.value) })} />}</Campo>
                  <Campo rotulo="Pontos">{(p) => <Entrada {...p} type="number" min={0} max={NOTA_MAXIMA} step={0.5} value={l.pontos} onChange={(e) => mudarNivel(l.id, { pontos: Number(e.target.value) })} />}</Campo>
                  <Campo rotulo="Nome do nível">{(p) => <Entrada {...p} value={l.descricao} onChange={(e) => mudarNivel(l.id, { descricao: e.target.value })} />}</Campo>
                  {!ro && <Botao variante="fantasma" className="text-erro-700 hover:bg-erro-50" aria-label={`Excluir nível ${l.descricao}`} onClick={() => mudar({ niveis: c.niveis.filter((x) => x.id !== l.id) })}><Trash2 className="size-4" aria-hidden /></Botao>}
                </div>
                <Campo rotulo="Regra do nível" className="mt-3" dica='Ex.: "atende no mínimo 2 dos itens"'>{(p) => <Entrada {...p} value={l.regra} onChange={(e) => mudarNivel(l.id, { regra: e.target.value })} />}</Campo>
                <fieldset className="mt-3">
                  <legend className="mb-2 text-sm font-medium text-cinza-800">Itens</legend>
                  <ul className="grid gap-2">
                    {l.itens.map((it) => (
                      <li key={it.id} className="flex flex-wrap items-center gap-2">
                        <label className="sr-only" htmlFor={`it-${it.id}`}>Texto do item</label>
                        <Entrada id={`it-${it.id}`} className="h-10 flex-1 basis-60" value={it.texto} onChange={(e) => mudarNivel(l.id, { itens: l.itens.map((x) => (x.id === it.id ? { ...x, texto: e.target.value } : x)) })} />
                        <Caixa rotulo="Obrigatório" checked={it.obrigatorio} onChange={(e) => mudarNivel(l.id, { itens: l.itens.map((x) => (x.id === it.id ? { ...x, obrigatorio: e.target.checked } : x)) })} />
                        {!ro && <Botao variante="fantasma" tamanho="sm" aria-label={`Excluir item ${it.texto}`} className="text-erro-700 hover:bg-erro-50" onClick={() => mudarNivel(l.id, { itens: l.itens.filter((x) => x.id !== it.id) })}><Trash2 className="size-4" aria-hidden /></Botao>}
                      </li>
                    ))}
                  </ul>
                  {!ro && <Botao variante="fantasma" tamanho="sm" className="mt-2" onClick={() => mudarNivel(l.id, { itens: [...l.itens, { id: uid(), texto: '', obrigatorio: false }] })}><Plus className="size-4" aria-hidden />Item</Botao>}
                </fieldset>
              </li>
            ))}
          </ol>
        </section>
      )}
    </Cartao>
  )
}
