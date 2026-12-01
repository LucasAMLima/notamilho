import { Loader2 } from 'lucide-react'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cx } from './cx'

type Variante = 'primario' | 'secundario' | 'fantasma' | 'perigo'
type Tamanho = 'sm' | 'md'

const base =
  'inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none transition-colors duration-[var(--dur-fast)] disabled:opacity-55 disabled:cursor-not-allowed'
const variantes: Record<Variante, string> = {
  primario: 'bg-petroleo-700 text-white hover:bg-petroleo-800 active:bg-petroleo-900',
  secundario: 'bg-superficie text-tinta border border-cinza-300 hover:bg-cinza-50 active:bg-cinza-100',
  fantasma: 'text-petroleo-700 hover:bg-petroleo-50 active:bg-petroleo-100',
  perigo: 'bg-erro-600 text-white hover:bg-erro-700',
}
const tamanhos: Record<Tamanho, string> = {
  sm: 'h-9 px-3 text-sm min-w-9',
  md: 'h-11 px-4 text-[15px] min-w-11',
}

export interface BotaoProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamanho?: Tamanho
  carregando?: boolean
}

export const Botao = forwardRef<HTMLButtonElement, BotaoProps>(function Botao(
  { variante = 'primario', tamanho = 'md', carregando, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx(base, variantes[variante], tamanhos[tamanho], className)}
      disabled={disabled || carregando}
      aria-busy={carregando || undefined}
      {...rest}
    >
      {carregando && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
})

export const classeBotao = (variante: Variante = 'primario', tamanho: Tamanho = 'md', extra?: string) =>
  cx(base, variantes[variante], tamanhos[tamanho], extra)
