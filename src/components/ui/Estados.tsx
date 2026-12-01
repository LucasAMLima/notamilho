import { AlertTriangle, Inbox } from 'lucide-react'
import type { ReactNode } from 'react'
import { Botao } from './Button'
import { cx } from './cx'

export function Esqueleto({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />
}

export function EsqueletoLista({ linhas = 6 }: { linhas?: number }) {
  return (
    <div role="status" aria-label="Carregando" className="flex flex-col gap-3 p-4">
      {Array.from({ length: linhas }, (_, i) => <Esqueleto key={i} className="h-10 w-full" />)}
    </div>
  )
}

export function Vazio({ titulo, texto, acao, icone }: { titulo: string; texto?: ReactNode; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
      <span className="mb-1 grid size-12 place-items-center rounded-full bg-petroleo-50 text-petroleo-700">{icone ?? <Inbox className="size-6" aria-hidden />}</span>
      <p className="font-serif text-lg font-semibold">{titulo}</p>
      {texto && <p className="max-w-md text-cinza-600">{texto}</p>}
      {acao && <div className="mt-3">{acao}</div>}
    </div>
  )
}

export function Erro({ erro, tentarDeNovo }: { erro: unknown; tentarDeNovo?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-erro-50 text-erro-700"><AlertTriangle className="size-6" aria-hidden /></span>
      <p className="font-serif text-lg font-semibold">Não foi possível carregar</p>
      <p className="max-w-md text-cinza-600">{erro instanceof Error ? erro.message : 'Tente de novo em instantes.'}</p>
      {tentarDeNovo && <Botao variante="secundario" onClick={tentarDeNovo} className="mt-2">Tentar de novo</Botao>}
    </div>
  )
}
