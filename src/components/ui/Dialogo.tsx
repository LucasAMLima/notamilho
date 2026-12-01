import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Botao } from './Button'

export function Dialogo({ aberto, aoMudar, titulo, descricao, children, rodape, largura = 'max-w-lg' }: {
  aberto: boolean; aoMudar: (v: boolean) => void; titulo: string; descricao?: ReactNode; children?: ReactNode; rodape?: ReactNode; largura?: string
}) {
  return (
    <D.Root open={aberto} onOpenChange={aoMudar}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/55 data-[state=open]:animate-in" />
        <D.Content className={`fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-24px)] ${largura} -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg bg-superficie shadow-pop focus:outline-none`}>
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
            <div>
              <D.Title className="font-serif text-xl font-semibold">{titulo}</D.Title>
              {descricao ? <D.Description className="mt-1 text-cinza-600">{descricao}</D.Description> : <D.Description className="sr-only">{titulo}</D.Description>}
            </div>
            <D.Close asChild>
              <Botao variante="fantasma" tamanho="sm" aria-label="Fechar"><X className="size-5" aria-hidden /></Botao>
            </D.Close>
          </div>
          {children && <div className="overflow-y-auto px-5 py-4">{children}</div>}
          {rodape && <div className="flex flex-wrap justify-end gap-2 border-t border-cinza-200 px-5 py-3">{rodape}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/** Diálogo de confirmação para ações destrutivas ou sensíveis. */
export function Confirmar({ gatilho, titulo, texto, rotuloConfirmar, perigo = true, aoConfirmar }: {
  gatilho: (abrir: () => void) => ReactNode; titulo: string; texto: ReactNode; rotuloConfirmar: string; perigo?: boolean; aoConfirmar: () => Promise<unknown> | void
}) {
  const [aberto, setAberto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  return (
    <>
      {gatilho(() => setAberto(true))}
      <Dialogo aberto={aberto} aoMudar={setAberto} titulo={titulo} descricao={texto}
        rodape={<>
          <Botao variante="secundario" onClick={() => setAberto(false)}>Cancelar</Botao>
          <Botao variante={perigo ? 'perigo' : 'primario'} carregando={ocupado} onClick={async () => {
            setOcupado(true)
            try { await aoConfirmar(); setAberto(false) } finally { setOcupado(false) }
          }}>{rotuloConfirmar}</Botao>
        </>} />
    </>
  )
}
