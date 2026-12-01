import type { HTMLAttributes, ReactNode } from 'react'
import { cx } from './cx'

export function Cartao({ className, ...p }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cx('rounded-lg border border-cinza-200 bg-superficie shadow-card', className)} {...p} />
}

export function CartaoTitulo({ titulo, acao, nivel = 2 }: { titulo: ReactNode; acao?: ReactNode; nivel?: 2 | 3 }) {
  const H = nivel === 2 ? 'h2' : 'h3'
  return (
    <div className="flex items-center justify-between gap-3 border-b border-cinza-200 px-4 py-3 sm:px-5">
      <H className="font-sans text-[15px] font-semibold">{titulo}</H>
      {acao}
    </div>
  )
}
