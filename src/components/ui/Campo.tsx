import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cx } from './cx'

interface CampoProps {
  rotulo: ReactNode
  dica?: ReactNode
  erro?: string | null
  obrigatorio?: boolean
  className?: string
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean; required?: boolean }) => ReactNode
}

/** Liga rótulo, dica e erro ao controle (corrige rótulos sem for/id do original). */
export function Campo({ rotulo, dica, erro, obrigatorio, className, children }: CampoProps) {
  const id = useId()
  const desc = [dica && `${id}-dica`, erro && `${id}-erro`].filter(Boolean).join(' ') || undefined
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-cinza-800">
        {rotulo}
        {obrigatorio && <span className="text-erro-700" aria-hidden> *</span>}
      </label>
      {children({ id, 'aria-describedby': desc, 'aria-invalid': erro ? true : undefined, required: obrigatorio })}
      {dica && !erro && <p id={`${id}-dica`} className="text-[13px] text-cinza-600">{dica}</p>}
      {erro && <p id={`${id}-erro`} className="text-[13px] font-medium text-erro-700">{erro}</p>}
    </div>
  )
}

const controle =
  'w-full rounded-md border border-cinza-300 bg-superficie px-3 text-[16px] sm:text-[15px] text-tinta placeholder:text-cinza-600 transition-colors hover:border-cinza-400 focus-visible:border-petroleo-600 aria-[invalid=true]:border-erro-600 disabled:bg-cinza-50 disabled:text-cinza-500'

export const Entrada = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Entrada({ className, ...p }, ref) {
  return <input ref={ref} className={cx(controle, 'h-11', className)} {...p} />
})

export const Selecao = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Selecao({ className, ...p }, ref) {
  return <select ref={ref} className={cx(controle, 'h-11 pr-8', className)} {...p} />
})

export const AreaTexto = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function AreaTexto({ className, ...p }, ref) {
  return <textarea ref={ref} className={cx(controle, 'py-2.5 min-h-24 leading-relaxed', className)} {...p} />
})

export function Caixa({ rotulo, descricao, className, ...p }: InputHTMLAttributes<HTMLInputElement> & { rotulo: ReactNode; descricao?: ReactNode }) {
  const id = useId()
  return (
    <div className={cx('flex items-start gap-3', className)}>
      <input id={id} type="checkbox" className="mt-0.5 size-5 shrink-0 accent-petroleo-700 cursor-pointer" {...p} />
      <label htmlFor={id} className="text-[15px] leading-snug cursor-pointer">
        {rotulo}
        {descricao && <span className="block text-[13px] text-cinza-600">{descricao}</span>}
      </label>
    </div>
  )
}
