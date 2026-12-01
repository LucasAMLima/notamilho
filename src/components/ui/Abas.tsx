import * as T from '@radix-ui/react-tabs'
import type { ReactNode } from 'react'

export function Abas({ abas, padrao, valor, aoMudar }: { abas: { id: string; rotulo: ReactNode; conteudo: ReactNode }[]; padrao?: string; valor?: string; aoMudar?: (v: string) => void }) {
  return (
    <T.Root defaultValue={padrao ?? abas[0].id} value={valor} onValueChange={aoMudar}>
      <T.List className="flex gap-1 overflow-x-auto border-b border-cinza-200" aria-label="Seções">
        {abas.map((a) => (
          <T.Trigger key={a.id} value={a.id}
            className="-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 text-[15px] font-medium text-cinza-600 hover:text-tinta data-[state=active]:border-petroleo-700 data-[state=active]:text-petroleo-800">
            {a.rotulo}
          </T.Trigger>
        ))}
      </T.List>
      {abas.map((a) => <T.Content key={a.id} value={a.id} className="pt-5 focus-visible:outline-none">{a.conteudo}</T.Content>)}
    </T.Root>
  )
}
