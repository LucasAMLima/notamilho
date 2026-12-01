import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Botao } from './Button'

export function Paginacao({ pagina, porPagina, total, aoMudar }: { pagina: number; porPagina: number; total: number; aoMudar: (p: number) => void }) {
  const ultima = Math.max(1, Math.ceil(total / porPagina))
  const de = total ? (pagina - 1) * porPagina + 1 : 0
  const ate = Math.min(total, pagina * porPagina)
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3 border-t border-cinza-200 px-4 py-3 text-sm text-cinza-700">
      <p aria-live="polite"><span className="num">{de}–{ate}</span> de <span className="num">{total}</span></p>
      <div className="flex items-center gap-1">
        <Botao variante="secundario" tamanho="sm" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)} aria-label="Página anterior"><ChevronLeft className="size-4" aria-hidden /></Botao>
        <span className="px-2">Página <span className="num">{pagina}</span> de <span className="num">{ultima}</span></span>
        <Botao variante="secundario" tamanho="sm" disabled={pagina >= ultima} onClick={() => aoMudar(pagina + 1)} aria-label="Próxima página"><ChevronRight className="size-4" aria-hidden /></Botao>
      </div>
    </nav>
  )
}
