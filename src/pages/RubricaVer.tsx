import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'
import * as api from '@/lib/api'
import { useSessao } from '@/lib/sessao'
import { Cabecalho, Cartao, Erro, EsqueletoLista, Selo, classeBotao, useTitulo } from '@/components/ui'

/** E3: a rubrica abre em modo leitura; editar é uma ação separada. */
export function RubricaVer() {
  const { id } = useParams({ strict: false }) as { id: string }
  const { pode } = useSessao()
  const q = useQuery({ queryKey: ['rubrica', id], queryFn: () => api.obterRubrica(id) })
  useTitulo(q.data?.nome ?? 'Rubrica')
  if (q.isPending) return <EsqueletoLista linhas={8} />
  if (q.isError) return <Erro erro={q.error} tentarDeNovo={() => q.refetch()} />
  const r = q.data
  const criterios = [...r.criterios].sort((a, b) => Number(a.desempate) - Number(b.desempate) || a.ordem - b.ordem)
  const max = criterios.filter((c) => !c.desempate).reduce((a, c) => a + Math.max(0, ...c.niveis.map((l) => l.pontos)), 0)

  return (
    <>
      <Cabecalho titulo={r.nome} migalhas={[{ rotulo: 'Rubricas', para: '/rubricas' }, { rotulo: r.nome }]}
        subtitulo={<span className="flex flex-wrap items-center gap-2"><Selo tom={r.ativa ? 'sucesso' : 'neutro'}>{r.ativa ? 'Ativa' : 'Inativa'}</Selo>Versão {r.versao} · {criterios.length} critérios · máximo de <span className="num">{max}</span> pontos mais desempate</span>}
        acoes={pode('admin') && <Link to="/rubricas/$id/editar" params={{ id }} className={classeBotao('primario')}><Pencil className="size-4" aria-hidden />Editar rubrica</Link>} />
      {r.descricao && <p className="-mt-2 mb-6 max-w-prose text-cinza-700">{r.descricao}</p>}

      <nav aria-label="Critérios desta rubrica" className="mb-5 flex flex-wrap gap-1.5">
        {criterios.map((c, i) => <a key={c.id} href={`#crit-${c.id}`} className="rounded-full border border-cinza-300 bg-superficie px-3 py-1.5 text-[14px] hover:border-petroleo-400">{c.desempate ? 'D' : i + 1}. {c.nome}</a>)}
      </nav>

      <ol className="grid gap-4">
        {criterios.map((c, i) => (
          <li key={c.id} id={`crit-${c.id}`} className="scroll-mt-6">
            <Cartao className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <h2 className="text-[21px]"><span className="num text-cinza-600">{c.desempate ? 'D' : i + 1}.</span> {c.nome}</h2>
                <div className="flex flex-wrap gap-1.5">
                  {c.desempate && <Selo tom="info" ponto={false}>Desempate: nota livre</Selo>}
                  {c.peso !== 1 && !c.desempate && <Selo ponto={false}>Peso {c.peso}</Selo>}
                  {c.permiteZerar && <Selo tom="erro" ponto={false}>Pode zerar</Selo>}
                </div>
              </div>
              {c.foco && <p className="mt-1 text-cinza-700">{c.foco}</p>}
              {c.permiteZerar && <p className="mt-2 text-[14px] text-erro-700">Zera quando: {c.condicaoZerar}</p>}
              {!c.desempate && (c.niveis.length === 0
                ? <p className="mt-3 rounded-md bg-aviso-50 px-4 py-3 text-[14px] text-aviso-700">Sem níveis cadastrados.</p>
                : (
                  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    {[...c.niveis].sort((a, b) => a.pontos - b.pontos).map((l) => (
                      <div key={l.id} className="rounded-md border border-cinza-200 p-3">
                        <p className="flex items-baseline justify-between gap-2"><span className="font-semibold">{l.descricao}</span><span className="num text-[20px] font-semibold">{l.pontos}</span></p>
                        {l.regra && <p className="mt-1 text-[13px] text-cinza-600">{l.regra}</p>}
                        {l.itens.length > 0 && (
                          <ul className="mt-2 list-disc space-y-1 pl-5 text-[14px]">
                            {l.itens.map((it) => <li key={it.id}>{it.texto}{it.obrigatorio && <Selo tom="destaque" ponto={false} className="ml-1.5 align-middle">obrigatório</Selo>}</li>)}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
            </Cartao>
          </li>
        ))}
      </ol>
    </>
  )
}
