import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { CENARIOS, CENARIOS_VALIDOS, DA_PARTE, NOMES_CURTOS, PARTES_COM_IA, chaveCenario, configuracaoPadrao, problemaNaConfiguracao } from '@/lib/distribuicao'
import { NOTA_MAXIMA, fmtPontos } from '@/lib/nota'
import { PARTES, type Configuracao, type Parte } from '@/lib/types'
import { Botao, Campo, Entrada, Selecao, cx } from '@/components/ui'

const numero = (t: string) => (t.trim() === '' ? 0 : Number(t.replace(',', '.')))

/** Campo de pontos que aceita vírgula e deixa digitar "12," sem perder o que foi digitado. */
function CampoPontos({ valor, aoMudar, className, ...p }: { valor: number; aoMudar: (t: string) => void; className?: string; id?: string; 'aria-label'?: string; 'aria-describedby'?: string }) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','))
  useEffect(() => { if (numero(texto) !== valor) setTexto(String(valor).replace('.', ',')) }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Entrada {...p} inputMode="decimal" className={className} value={texto} onChange={(e) => { if (/^\d{0,3}([.,]\d?)?$/.test(e.target.value)) { setTexto(e.target.value); aoMudar(e.target.value) } }} />
}

/**
 * Configuração da nota: rubrica de cada parte e quanto vale cada parte
 * nas duas combinações aceitas (PDF + vídeo e PPT + vídeo).
 */
export function SecaoPontos() {
  const qc = useQueryClient()
  const atual = useQuery({ queryKey: ['configuracao'], queryFn: api.obterConfiguracao })
  const rubricas = useQuery({ queryKey: ['rubricas'], queryFn: api.listarRubricas })
  const [cfg, setCfg] = useState<Configuracao | null>(null)
  useEffect(() => { if (atual.data) setCfg(atual.data) }, [atual.data])
  const salvar = useMutation({
    mutationFn: () => api.salvarConfiguracao(cfg!),
    onSuccess: (c) => { setCfg(c); qc.invalidateQueries(); toast.success('Distribuição de pontos salva.') },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Não foi possível salvar.'),
  })
  if (!cfg) return <p className="text-cinza-600">Carregando…</p>

  const problema = problemaNaConfiguracao(cfg)
  const mudou = JSON.stringify(cfg) !== JSON.stringify(atual.data)
  const mudarRubrica = (p: Parte, id: string) => setCfg((c) => c && ({ ...c, rubricas: { ...c.rubricas, [p]: id || undefined } }))
  const mudarPontos = (ps: Parte[], p: Parte, t: string) => setCfg((c) => {
    if (!c) return c
    const k = chaveCenario(ps)
    return { ...c, cenarios: { ...c.cenarios, [k]: { pontos: { ...c.cenarios[k]?.pontos, [p]: numero(t) } } } }
  })

  return (
    <div className="grid gap-6">
      <div>
        <h3 className="mb-1 font-sans text-[15px] font-semibold">Rubrica de cada parte</h3>
        <p className="mb-3 text-[14px] text-cinza-600">A correção (do professor ou da IA) usa a rubrica escolhida para cada arquivo. A IA corrige PDF e PPT; o vídeo é só do professor.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {PARTES.map((p) => (
            <Campo key={p} rotulo={`Rubrica ${DA_PARTE[p]}`} dica={PARTES_COM_IA.includes(p) ? 'Professor ou IA' : 'Só o professor'}>
              {(props) => (
                <Selecao {...props} value={cfg.rubricas[p] ?? ''} onChange={(e) => mudarRubrica(p, e.target.value)}>
                  <option value="">Escolha…</option>
                  {rubricas.data?.map((r) => <option key={r.id} value={r.id}>{r.nome}{r.ativa ? '' : ' (inativa)'}</option>)}
                </Selecao>
              )}
            </Campo>
          ))}
        </div>
        {rubricas.data && !rubricas.data.length && <p className="mt-2 text-[14px] text-aviso-700">Nenhuma rubrica cadastrada ainda. Crie as rubricas na página Rubricas.</p>}
      </div>

      <div>
        <h3 className="mb-1 font-sans text-[15px] font-semibold">Pontos por combinação de arquivos</h3>
        <p className="mb-3 text-[14px] text-cinza-600">
          Só PDF + vídeo ou PPT + vídeo valem nota, e cada combinação precisa somar {NOTA_MAXIMA}.
          Projeto com um arquivo só é rejeitado ao criar a avaliação. PDF e PPT juntos não são aceitos no cadastro.
        </p>
        <div className="overflow-x-auto rounded-md border border-cinza-200">
          <table className="w-full min-w-[520px] text-[14px]">
            <caption className="sr-only">Pontos de cada parte em cada combinação de arquivos</caption>
            <thead className="bg-cinza-50 text-left text-cinza-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Arquivos enviados</th>
                {PARTES.map((p) => <th key={p} scope="col" className="px-3 py-2 text-right font-medium">{NOMES_CURTOS[p]}</th>)}
                <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {CENARIOS.map((ps) => {
                const k = chaveCenario(ps)
                const nome = ps.map((p) => NOMES_CURTOS[p]).join(' + ')
                const valido = CENARIOS_VALIDOS.some((v) => chaveCenario(v) === k)
                const valores = cfg.cenarios[k]?.pontos ?? {}
                const total = ps.reduce((a, p) => a + (Number.isFinite(valores[p]) ? valores[p]! : 0), 0)
                return (
                  <tr key={k} className="border-t border-cinza-200" data-cenario={k}>
                    <th scope="row" className="px-3 py-2 text-left font-medium">{valido ? nome : `Só ${nome}`}</th>
                    {valido
                      ? <>
                          {PARTES.map((p) => (
                            <td key={p} className="px-3 py-1.5 text-right">
                              {!ps.includes(p) ? <span className="text-cinza-400">—</span>
                                : <div className="ml-auto w-20"><CampoPontos aria-label={`${NOMES_CURTOS[p]} em ${nome}`} className="h-9 text-right" valor={valores[p] ?? 0} aoMudar={(t) => mudarPontos(ps, p, t)} /></div>}
                            </td>
                          ))}
                          <td className={cx('num px-3 py-2 text-right font-semibold', Math.abs(total - NOTA_MAXIMA) > 0.001 && 'text-erro-700')}>{fmtPontos(total)}</td>
                        </>
                      : <td colSpan={PARTES.length + 1} className="px-3 py-2 text-right font-medium text-erro-700">Rejeitado</td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {problema && <p role="alert" className="text-[14px] font-medium text-erro-700">{problema}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Botao onClick={() => salvar.mutate()} carregando={salvar.isPending} disabled={!mudou || !!problema}>Salvar distribuição</Botao>
        <Botao variante="secundario" onClick={() => setCfg((c) => c && ({ ...configuracaoPadrao(), rubricas: c.rubricas }))}>Voltar ao padrão (50 + 50)</Botao>
        {mudou && <Botao variante="fantasma" onClick={() => setCfg(atual.data ?? null)}>Desfazer</Botao>}
      </div>
      <p className="text-[13px] text-cinza-600">As mudanças valem para as próximas correções salvas. Uma avaliação já salva mantém a nota até ser salva de novo.</p>
    </div>
  )
}
