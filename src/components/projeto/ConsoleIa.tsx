import { Bot, CircleCheck, FileSearch, Square, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ponte, type LinhaProgresso } from '@/lib/armazenamento'
import { Botao, cx } from '@/components/ui'

/** Guarda as linhas de andamento do Claude Code enquanto `ativo`; limpa ao começar de novo. */
export function useProgressoIa(ativo: boolean) {
  const [linhas, setLinhas] = useState<(LinhaProgresso & { em: number })[]>([])
  useEffect(() => {
    if (!ativo) return
    setLinhas([])
    return ponte.aoProgressoIa((l) => setLinhas((xs) => [...xs.slice(-300), { ...l, em: Date.now() }]))
  }, [ativo])
  return linhas
}

const ICONES = { info: Bot, texto: Bot, pensando: Bot, ferramenta: FileSearch, aviso: TriangleAlert, ok: CircleCheck } as const

/** Painel tipo console com o que o Claude Code está fazendo, em tempo real. */
export function ConsoleIa({ linhas, rodando, titulo = 'Claude Code', className }: { linhas: (LinhaProgresso & { em: number })[]; rodando: boolean; titulo?: string; className?: string }) {
  const fim = useRef<HTMLDivElement>(null)
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => { fim.current?.scrollIntoView({ block: 'nearest' }) }, [linhas.length])
  useEffect(() => {
    if (!rodando) return
    const t = setInterval(() => setAgora(Date.now()), 1000)
    return () => clearInterval(t)
  }, [rodando])
  if (!rodando && !linhas.length) return null
  const seg = Math.max(0, Math.round((agora - (linhas[0]?.em ?? agora)) / 1000))
  return (
    <div className={cx('overflow-hidden rounded-lg border border-cinza-800 bg-[#10181b] text-[13px] text-[#d7e3e6]', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <span className="flex items-center gap-2 font-semibold">
          <span className={cx('size-2 rounded-full', rodando ? 'animate-pulse bg-sol-400' : 'bg-[#4ade80]')} aria-hidden />{titulo}
        </span>
        <span className="flex items-center gap-2">
          {rodando && <span className="num text-white/60">{Math.floor(seg / 60)}:{String(seg % 60).padStart(2, '0')}</span>}
          {rodando && (
            <Botao tamanho="sm" variante="secundario" className="h-7 border-white/20 bg-transparent px-2 text-[12px] text-white hover:bg-white/10" onClick={() => ponte.iaCancelar()}>
              <Square className="size-3" aria-hidden />Cancelar
            </Botao>
          )}
        </span>
      </div>
      <div role="log" aria-live="polite" aria-label="Andamento da correção" className="max-h-72 overflow-y-auto px-3 py-2 font-mono leading-relaxed">
        {linhas.map((l, i) => {
          const I = ICONES[l.tipo] ?? Bot
          return (
            <div key={i} className={cx('flex gap-2 py-0.5', l.tipo === 'pensando' && 'text-white/50 italic', l.tipo === 'ferramenta' && 'text-[#8fd3e8]', l.tipo === 'aviso' && 'text-sol-300', l.tipo === 'ok' && 'text-[#8be0a4]')}>
              <I className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 whitespace-pre-wrap break-words">{l.tipo === 'pensando' && l.texto.length > 400 ? `${l.texto.slice(0, 400)}…` : l.texto}</span>
            </div>
          )
        })}
        {rodando && <div className="py-0.5 text-white/50">▍</div>}
        <div ref={fim} />
      </div>
    </div>
  )
}
