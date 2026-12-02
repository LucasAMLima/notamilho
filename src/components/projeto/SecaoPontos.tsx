import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { CENARIOS, NOMES_CURTOS, NOMES_PARTE, PARTES_COM_IA, cenarioPadrao, chaveCenario, configuracaoPadrao, problemaNaConfiguracao } from '@/lib/distribuicao'
import { NOTA_MAXIMA, fmtPontos } from '@/lib/nota'
import { PARTES, type Configuracao, type Parte } from '@/lib/types'
import { Botao, Campo, Caixa, Entrada, Selecao, cx } from '@/components/ui'

const numero = (t: string) => (t.trim() === '' ? 0 : Number(t.replace(',', '.')))

/** Campo de pontos que aceita vírgula e deixa digitar "12," sem perder o que foi digitado. */
function CampoPontos({ valor, aoMudar, className, ...p }: { valor: number; aoMudar: (t: string) => void; className?: string; id?: string; 'aria-label'?: string; 'aria-describedby'?: string }) {
  const [texto, setTexto] = useState(String(valor).replace('.', ','))
  useEffect(() => { if (numero(texto) !== valor) setTexto(String(valor).replace('.', ',')) }, [valor]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Entrada {...p} inputMode="decimal" className={className} value={texto} onChange={(e) => { if (/^\d{0,3}([.,]\d?)?$/.test(e.target.value)) { setTexto(e.target.value); aoMudar(e.target.value) } }} />
}

/**
 * Configuração da nota: rubrica de cada parte, pesos (projeto completo) e
 * quanto vale cada parte em cada combinação de arquivos presentes.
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
  const somaPesos = PARTES.reduce((a, p) => a + (Number.isFinite(cfg.pesos[p]) ? cfg.pesos[p] : 0), 0)

  const mudarPeso = (p: Parte, t: string) => setCfg((c) => c && ({ ...c, pesos: { ...c.pesos, [p]: numero(t) } }))
  const mudarRubrica = (p: Parte, id: string) => setCfg((c) => c && ({ ...c, rubricas: { ...c.rubricas, [p]: id || undefined } }))
  const personalizar = (ps: Parte[], sim: boolean) => setCfg((c) => {
    if (!c) return c
    const k = chaveCenario(ps)
    const cenarios = { ...c.cenarios }
    if (sim) cenarios[k] = { personalizado: true, pontos: cenarioPadrao(c.pesos, ps) }
    else delete cenarios[k]
    return { ...c, cenarios }
  })
  const mudarCenario = (ps: Parte[], p: Parte, t: string) => setCfg((c) => {
    if (!c) return c
    const k = chaveCenario(ps)
    const atualC = c.cenarios[k]
    return { ...c, cenarios: { ...c.cenarios, [k]: { personalizado: true, pontos: { ...atualC?.pontos, [p]: numero(t) } } } }
  })

  return (
    <div className="grid gap-6">
      <div>
        <h3 className="mb-1 font-sans text-[15px] font-semibold">Rubrica de cada parte</h3>
        <p className="mb-3 text-[14px] text-cinza-600">A correção (do professor ou da IA) usa a rubrica escolhida para cada arquivo. A IA corrige PDF e PPT; o vídeo é só do professor.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {PARTES.map((p) => (
            <Campo key={p} rotulo={`Rubrica do ${NOMES_PARTE[p]}`} dica={PARTES_COM_IA.includes(p) ? 'Professor ou IA' : 'Só o professor'}>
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
        <h3 className="mb-1 font-sans text-[15px] font-semibold">Pesos (projeto com os 3 arquivos)</h3>
        <p className="mb-3 text-[14px] text-cinza-600">Quanto vale cada parte na nota de {NOTA_MAXIMA}. Precisam somar {NOTA_MAXIMA}.</p>
        <div className="grid grid-cols-3 gap-3 sm:max-w-md">
          {PARTES.map((p) => (
            <Campo key={p} rotulo={NOMES_CURTOS[p]}>
              {(props) => <CampoPontos id={props.id} aria-describedby={props['aria-describedby']} valor={cfg.pesos[p]} aoMudar={(t) => mudarPeso(p, t)} />}
            </Campo>
          ))}
        </div>
        <p className={cx('mt-2 text-[14px]', somaPesos === NOTA_MAXIMA ? 'text-cinza-600' : 'font-medium text-erro-700')}>Soma: <span className="num">{fmtPontos(somaPesos)}</span> de {NOTA_MAXIMA}</p>
      </div>

      <div>
        <h3 className="mb-1 font-sans text-[15px] font-semibold">Quando falta algum arquivo</h3>
        <p className="mb-3 text-[14px] text-cinza-600">
          Por padrão, os pontos de quem faltou são redistribuídos entre os arquivos enviados, na proporção dos pesos.
          Marque "Personalizar" para digitar outros valores. Um cenário pode somar menos de {NOTA_MAXIMA} (por exemplo, para o projeto sem vídeo perder esses pontos).
        </p>
        <div className="overflow-x-auto rounded-md border border-cinza-200">
          <table className="w-full min-w-[560px] text-[14px]">
            <caption className="sr-only">Pontos de cada parte em cada cenário de arquivos</caption>
            <thead className="bg-cinza-50 text-left text-cinza-600">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Arquivos enviados</th>
                {PARTES.map((p) => <th key={p} scope="col" className="px-3 py-2 text-right font-medium">{NOMES_CURTOS[p]}</th>)}
                <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
                <th scope="col" className="px-3 py-2 font-medium">Personalizar</th>
              </tr>
            </thead>
            <tbody>
              {CENARIOS.map((ps) => {
                const k = chaveCenario(ps)
                const completo = ps.length === PARTES.length
                const c = cfg.cenarios[k]
                const pers = !completo && !!c?.personalizado
                const valores = pers ? c!.pontos : cenarioPadrao(cfg.pesos, ps)
                const total = ps.reduce((a, p) => a + (valores[p] ?? 0), 0)
                const nome = ps.map((p) => NOMES_CURTOS[p]).join(' + ')
                return (
                  <tr key={k} className="border-t border-cinza-200" data-cenario={k}>
                    <th scope="row" className="px-3 py-2 text-left font-medium">{nome}</th>
                    {PARTES.map((p) => (
                      <td key={p} className="px-3 py-1.5 text-right">
                        {!ps.includes(p) ? <span className="text-cinza-400">—</span>
                          : pers ? <div className="ml-auto w-20"><CampoPontos aria-label={`${NOMES_CURTOS[p]} no cenário ${nome}`} className="h-9 text-right" valor={valores[p] ?? 0} aoMudar={(t) => mudarCenario(ps, p, t)} /></div>
                          : <span className="num">{fmtPontos(valores[p] ?? 0)}</span>}
                      </td>
                    ))}
                    <td className={cx('num px-3 py-2 text-right font-semibold', total > NOTA_MAXIMA + 0.001 && 'text-erro-700')}>{fmtPontos(total)}</td>
                    <td className="px-3 py-2">
                      {completo ? <span className="text-[13px] text-cinza-600">Usa os pesos</span>
                        : <Caixa rotulo={<span className="sr-only">Personalizar {nome}</span>} checked={pers} onChange={(e) => personalizar(ps, e.target.checked)} />}
                    </td>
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
        <Botao variante="secundario" onClick={() => setCfg((c) => c && ({ ...configuracaoPadrao(), rubricas: c.rubricas }))}>Voltar ao padrão (30, 30, 40)</Botao>
        {mudou && <Botao variante="fantasma" onClick={() => setCfg(atual.data ?? null)}>Desfazer</Botao>}
      </div>
      <p className="text-[13px] text-cinza-600">As mudanças valem para as próximas correções salvas. Uma avaliação já salva mantém a nota até ser salva de novo.</p>
    </div>
  )
}
