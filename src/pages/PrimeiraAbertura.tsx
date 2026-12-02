import { FolderOpen, HardDrive, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import * as api from '@/lib/api'
import { ponte } from '@/lib/armazenamento'
import { Botao, Campo, Cartao, Entrada } from '@/components/ui'
import { Marca } from '@/components/layout/Shell'

/** Primeira abertura (ou pasta de dados sumiu): escolhe onde guardar tudo. */
export function PrimeiraAbertura({ aoConcluir, erro: erroInicial }: { aoConcluir: () => void; erro?: string }) {
  const [nome, setNome] = useState('')
  const [erro, setErro] = useState<string | null>(erroInicial ?? null)
  const [ocupado, setOcupado] = useState(false)

  async function escolher() {
    setOcupado(true); setErro(null)
    try {
      const r = await ponte.escolherPasta()
      if (!r) return
      await api.carregarDados()
      if (nome.trim()) await api.salvarAvaliador(nome)
      aoConcluir()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não consegui usar essa pasta.') } finally { setOcupado(false) }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-fundo p-4">
      <main className="w-full max-w-xl">
        <div className="mb-6 flex justify-center text-petroleo-800"><Marca claro={false} /></div>
        <Cartao className="p-6 sm:p-8">
          <h1 className="text-[26px]">{erroInicial ? 'Escolha a pasta de dados' : 'Boas-vindas ao Notamilho'}</h1>
          <p className="mt-2 text-cinza-600">
            {erroInicial ? 'Não encontramos a pasta de dados usada antes. Escolha onde ela está agora, ou uma pasta nova.' : 'Antes de começar, escolha a pasta onde o programa vai guardar projetos, avaliações, rubricas e as cópias dos PDFs e apresentações.'}
          </p>
          <ul className="mt-5 grid gap-3 text-[14px]">
            <li className="flex gap-3"><HardDrive className="mt-0.5 size-5 shrink-0 text-petroleo-700" aria-hidden />Tudo fica só neste computador, nessa pasta. Não há login nem servidor.</li>
            <li className="flex gap-3"><FolderOpen className="mt-0.5 size-5 shrink-0 text-petroleo-700" aria-hidden />Pode ser em Documentos, num pendrive ou numa pasta sincronizada (OneDrive, Google Drive).</li>
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-petroleo-700" aria-hidden />Se escolher uma pasta que já tem dados do Notamilho, eles são abertos.</li>
          </ul>
          {!erroInicial && (
            <Campo rotulo="Seu nome (opcional)" dica="Aparece no histórico das avaliações. Dá para mudar depois." className="mt-6">
              {(p) => <Entrada {...p} value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />}
            </Campo>
          )}
          {erro && <p role="alert" className="mt-4 text-[14px] font-medium text-erro-700">{erro}</p>}
          <Botao className="mt-6 w-full" carregando={ocupado} onClick={escolher}><FolderOpen className="size-4" aria-hidden />Escolher pasta de dados</Botao>
        </Cartao>
      </main>
    </div>
  )
}
