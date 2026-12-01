import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

export function useTitulo(t: string) {
  useEffect(() => { document.title = t ? `${t} · Notamilho` : 'Notamilho' }, [t])
}

export interface Migalha { rotulo: string; para?: string; params?: Record<string, string> }

export function Cabecalho({ titulo, subtitulo, migalhas, acoes, extra }: { titulo: ReactNode; subtitulo?: ReactNode; migalhas?: Migalha[]; acoes?: ReactNode; extra?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-3">
      {migalhas && (
        <nav aria-label="Trilha">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-cinza-600">
            {migalhas.map((m, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="size-3.5" aria-hidden />}
                {m.para ? <Link to={m.para} params={m.params} className="hover:text-petroleo-700 hover:underline">{m.rotulo}</Link> : <span aria-current="page">{m.rotulo}</span>}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[28px] sm:text-[34px]">{titulo}</h1>
          {subtitulo && <div className="mt-1.5 text-cinza-600">{subtitulo}</div>}
        </div>
        {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
      </div>
      {extra}
    </header>
  )
}
