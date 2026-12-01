import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import type { Ordem } from '@/lib/api'

export function CabecalhoOrdenavel({ campo, rotulo, ordem, aoOrdenar, alinhar = 'left' }: { campo: string; rotulo: string; ordem?: Ordem; aoOrdenar: (o: Ordem) => void; alinhar?: 'left' | 'right' }) {
  const ativo = ordem?.campo === campo
  const Icone = !ativo ? ArrowUpDown : ordem!.direcao === 'asc' ? ArrowUp : ArrowDown
  return (
    <th scope="col" aria-sort={ativo ? (ordem!.direcao === 'asc' ? 'ascending' : 'descending') : 'none'} className={`px-4 py-2.5 font-medium ${alinhar === 'right' ? 'text-right' : 'text-left'}`}>
      <button type="button" className="inline-flex items-center gap-1 rounded hover:text-tinta"
        onClick={() => aoOrdenar({ campo, direcao: ativo && ordem!.direcao === 'asc' ? 'desc' : 'asc' })}>
        {rotulo}<Icone className={`size-3.5 ${ativo ? '' : 'opacity-50'}`} aria-hidden />
      </button>
    </th>
  )
}
