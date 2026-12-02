import { ExternalLink, FileText, FolderOpen, Presentation, Video } from 'lucide-react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { NOMES_PARTE } from '@/lib/distribuicao'
import { fmtPontos } from '@/lib/nota'
import { tamanho } from '@/lib/rotulos'
import { PARTES, type Parte, type Projeto } from '@/lib/types'
import { Botao, cx } from '@/components/ui'

const ICONES = { pdf: FileText, ppt: Presentation, video: Video } as const

const aviso = (e: unknown) => toast.error(e instanceof Error ? e.message : 'Não consegui abrir o arquivo.')

/** Os três arquivos do projeto, com botões para abrir no programa padrão do Windows. */
export function ArquivosDoProjeto({ projeto: p, pontos, compacto }: { projeto: Projeto; pontos?: Partial<Record<Parte, number>>; compacto?: boolean }) {
  return (
    <ul className={cx('grid gap-2', !compacto && 'sm:grid-cols-3')}>
      {PARTES.map((parte) => {
        const Icone = ICONES[parte]
        const arq = parte === 'video' ? p.video : p[parte]
        const detalhe = !arq ? 'Não enviado'
          : parte === 'video' ? (p.video!.tipo === 'link' ? p.video!.endereco : p.video!.nome)
          : `${arq.nome} · ${tamanho((arq as { tamanho: number }).tamanho)}`
        return (
          <li key={parte} className={cx('flex flex-col gap-2 rounded-md border p-3', arq ? 'border-cinza-200' : 'border-dashed border-cinza-300 bg-cinza-50')}>
            <div className="flex items-start gap-2">
              <Icone className={cx('mt-0.5 size-4 shrink-0', arq ? 'text-petroleo-700' : 'text-cinza-400')} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="flex items-baseline justify-between gap-2 font-medium">
                  <span>{NOMES_PARTE[parte]}</span>
                  {pontos && pontos[parte] !== undefined && <span className="num shrink-0 text-[13px] font-normal text-cinza-600">vale {fmtPontos(pontos[parte]!)}</span>}
                </p>
                <p className={cx('truncate text-[13px]', arq ? 'text-cinza-700' : 'text-cinza-500')} title={detalhe}>{detalhe}</p>
              </div>
            </div>
            {arq && (
              <div className="flex flex-wrap gap-1.5">
                <Botao tamanho="sm" variante="secundario" onClick={() => api.abrirAnexo(p, parte).catch(aviso)}>
                  <ExternalLink className="size-4" aria-hidden />{parte === 'video' && p.video?.tipo === 'link' ? 'Abrir link' : 'Abrir'}
                </Botao>
                {parte !== 'video' && (
                  <Botao tamanho="sm" variante="fantasma" onClick={() => api.mostrarAnexo(p.id, parte).catch(aviso)} aria-label={`Mostrar ${NOMES_PARTE[parte]} na pasta`}>
                    <FolderOpen className="size-4" aria-hidden />Na pasta
                  </Botao>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
