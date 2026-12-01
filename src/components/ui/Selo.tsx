import type { ReactNode } from 'react'
import type { Tom } from '@/lib/rotulos'
import { cx } from './cx'

const tons: Record<Tom, string> = {
  neutro: 'bg-cinza-100 text-cinza-800',
  info: 'bg-info-50 text-info-700',
  aviso: 'bg-aviso-50 text-aviso-700',
  sucesso: 'bg-sucesso-50 text-sucesso-700',
  erro: 'bg-erro-50 text-erro-700',
  destaque: 'bg-trigo-100 text-trigo-900',
}
const pontos: Record<Tom, string> = {
  neutro: 'bg-cinza-500', info: 'bg-info-700', aviso: 'bg-aviso-700', sucesso: 'bg-sucesso-700', erro: 'bg-erro-700', destaque: 'bg-trigo-700',
}

export function Selo({ tom = 'neutro', children, ponto = true, className }: { tom?: Tom; children: ReactNode; ponto?: boolean; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium whitespace-nowrap', tons[tom], className)}>
      {ponto && <span className={cx('size-1.5 rounded-full', pontos[tom])} aria-hidden />}
      {children}
    </span>
  )
}
