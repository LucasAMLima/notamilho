import { Link } from '@tanstack/react-router'
import { classeBotao, useTitulo } from '@/components/ui'

export function NaoEncontrado() {
  useTitulo('Página não encontrada')
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center">
      <p className="num text-[64px] font-semibold leading-none text-petroleo-700">404</p>
      <h1 className="mt-4 text-[28px]">Página não encontrada</h1>
      <p className="mt-2 text-cinza-600">O endereço pode ter mudado ou o item foi excluído.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link to="/" className={classeBotao('primario')}>Ir para o início</Link>
        <Link to="/projetos" className={classeBotao('secundario')}>Ver projetos</Link>
        <Link to="/avaliacoes" className={classeBotao('secundario')}>Ver avaliações</Link>
      </div>
    </div>
  )
}
