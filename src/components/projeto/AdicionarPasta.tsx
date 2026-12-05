import { useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, CircleX, FolderInput } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { ponte, type LeituraPastaProjetos } from '@/lib/armazenamento'
import { Botao, Dialogo, Selo } from '@/components/ui'

const SELO = {
  cadastrar: { tom: 'sucesso', rotulo: 'Será cadastrado', Icone: CircleCheck },
  rejeitar: { tom: 'erro', rotulo: 'Cadastrado e rejeitado', Icone: CircleX },
  ignorar: { tom: 'aviso', rotulo: 'Fica de fora', Icone: CircleAlert },
} as const

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/**
 * Botão "Adicionar pasta de projetos": o usuário escolhe uma pasta com uma subpasta por projeto
 * (nome da subpasta = nome do projeto; dentro, PDF + vídeo ou PPT + vídeo).
 * Antes de cadastrar, mostra o que vai acontecer com cada subpasta.
 */
export function AdicionarPasta() {
  const qc = useQueryClient()
  const [lendo, setLendo] = useState(false)
  const [leitura, setLeitura] = useState<LeituraPastaProjetos | null>(null)
  const [planos, setPlanos] = useState<api.PlanoSubpasta[]>([])
  const [progresso, setProgresso] = useState<{ feitos: number; total: number; nome: string } | null>(null)
  const [resultado, setResultado] = useState<api.ResultadoPasta | null>(null)

  async function escolher() {
    setLendo(true)
    try {
      const l = await ponte.lerPastaDeProjetos()
      if (!l) return
      setResultado(null)
      setLeitura(l)
      setPlanos(api.planejarPastaDeProjetos(l))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui ler a pasta.')
    } finally { setLendo(false) }
  }

  async function cadastrar() {
    setProgresso({ feitos: 0, total: 0, nome: '' })
    try {
      const r = await api.cadastrarPastaDeProjetos(planos, (feitos, total, nome) => setProgresso({ feitos, total, nome }))
      setResultado(r)
      qc.invalidateQueries()
      const partes = [r.cadastrados && plural(r.cadastrados, 'projeto cadastrado', 'projetos cadastrados'), r.rejeitados && plural(r.rejeitados, 'rejeitado automaticamente', 'rejeitados automaticamente')].filter(Boolean)
      if (partes.length) toast.success(`${partes.join(', ')}.`)
      if (!r.falhas.length) fechar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Não consegui cadastrar os projetos.')
      qc.invalidateQueries()
    } finally { setProgresso(null) }
  }

  function fechar() { setLeitura(null); setPlanos([]); setResultado(null) }

  const conta = (a: api.PlanoSubpasta['acao']) => planos.filter((p) => p.acao === a).length
  const aCadastrar = conta('cadastrar') + conta('rejeitar')
  const ocupado = progresso !== null

  return (
    <>
      <Botao variante="secundario" onClick={escolher} carregando={lendo}>
        {!lendo && <FolderInput className="size-4" aria-hidden />}Adicionar pasta de projetos
      </Botao>
      <Dialogo aberto={!!leitura} aoMudar={(v) => { if (!v && !ocupado) fechar() }} titulo="Adicionar pasta de projetos" largura="max-w-3xl"
        descricao={leitura && <>Pasta <span className="font-medium text-tinta">{leitura.nomePasta}</span>. Cada subpasta vira um projeto com o nome dela. Ela precisa ter um PDF ou um PPT junto com um vídeo; com um arquivo só, o projeto é cadastrado e rejeitado automaticamente.</>}
        rodape={resultado ? <Botao onClick={fechar}>Fechar</Botao> : <>
          <Botao variante="secundario" onClick={fechar} disabled={ocupado}>Cancelar</Botao>
          <Botao onClick={cadastrar} carregando={ocupado} disabled={!aCadastrar}>
            {aCadastrar ? `Cadastrar ${plural(aCadastrar, 'projeto', 'projetos')}` : 'Nada para cadastrar'}
          </Botao>
        </>}>
        {resultado ? (
          <div className="grid gap-3" role="status">
            <p>{plural(resultado.cadastrados, 'projeto cadastrado', 'projetos cadastrados')} e {plural(resultado.rejeitados, 'rejeitado automaticamente', 'rejeitados automaticamente')}.</p>
            <p className="font-medium text-erro-700">{plural(resultado.falhas.length, 'pasta não pôde ser cadastrada', 'pastas não puderam ser cadastradas')}:</p>
            <ul className="grid gap-1.5 text-[14px]">
              {resultado.falhas.map((f) => <li key={f.nome}><span className="font-medium">{f.nome}</span>: <span className="text-cinza-700">{f.erro}</span></li>)}
            </ul>
          </div>
        ) : !planos.length ? (
          <p className="text-cinza-700">
            {leitura?.arquivosSoltos
              ? 'Essa pasta não tem subpastas, só arquivos. Parece a pasta de um projeto só: escolha a pasta de cima, a que guarda as pastas dos projetos.'
              : 'Essa pasta não tem subpastas. Escolha a pasta que guarda uma pasta para cada projeto.'}
          </p>
        ) : (
          <div className="grid gap-3">
            <p className="flex flex-wrap gap-2 text-[14px]" aria-live="polite">
              <Selo tom="sucesso">{plural(conta('cadastrar'), 'para cadastrar', 'para cadastrar')}</Selo>
              {conta('rejeitar') > 0 && <Selo tom="erro">{plural(conta('rejeitar'), 'será rejeitado', 'serão rejeitados')}</Selo>}
              {conta('ignorar') > 0 && <Selo tom="aviso">{plural(conta('ignorar'), 'fica de fora', 'ficam de fora')}</Selo>}
            </p>
            {progresso && progresso.total > 0 && (
              <div role="status" className="grid gap-1.5 text-[14px] text-petroleo-800">
                <span>Cadastrando {Math.min(progresso.feitos + 1, progresso.total)} de {progresso.total}{progresso.nome && `: ${progresso.nome}`}…</span>
                <progress className="h-2 w-full accent-petroleo-700" max={progresso.total} value={progresso.feitos} />
              </div>
            )}
            <ul className="divide-y divide-cinza-200 rounded-md border border-cinza-200" aria-label="Subpastas encontradas">
              {planos.map((p) => {
                const s = SELO[p.acao]
                const arquivos = [p.pdf, p.ppt, p.video].filter(Boolean).map((a) => a!.nome)
                return (
                  <li key={p.nome} data-acao={p.acao} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-3 py-2.5">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 font-medium"><s.Icone className="size-4 shrink-0" aria-hidden />{p.nome}</span>
                      <span className="block text-[13px] text-cinza-600">{p.motivo}{arquivos.length > 0 && p.acao !== 'ignorar' && ` · ${arquivos.join(', ')}`}</span>
                    </span>
                    <Selo tom={s.tom}>{s.rotulo}</Selo>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </Dialogo>
    </>
  )
}
