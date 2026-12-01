import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { ClipboardCheck, FolderKanban, Home, LogOut, Menu, Monitor, Moon, ScrollText, Sun, Users, X } from 'lucide-react'
import { definirTema, useTema, type Tema } from '@/lib/tema'
import { useEffect, useState } from 'react'
import { useSessao } from '@/lib/sessao'
import { perfis } from '@/lib/rotulos'
import { Botao, cx } from '@/components/ui'

const itens = [
  { para: '/', rotulo: 'Início', icone: Home, exato: true },
  { para: '/projetos', rotulo: 'Projetos', icone: FolderKanban },
  { para: '/avaliacoes', rotulo: 'Avaliações', icone: ClipboardCheck },
  { para: '/rubricas', rotulo: 'Rubricas', icone: ScrollText },
  { para: '/usuarios', rotulo: 'Usuários', icone: Users, admin: true },
] as const

export function Marca({ claro = true }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={claro ? '#175f6e' : '#0f4c5c'} />
        <path d="M16 4.5c3.6 0 5.6 4.6 5.6 10.4 0 5.2-2.3 9.6-5.6 9.6s-5.6-4.4-5.6-9.6C10.4 9.1 12.4 4.5 16 4.5z" fill="#ffc93c" />
        <path d="M13.2 9h5.6M12.2 12.6h7.6M12 16.2h8M12.3 19.8h7.4M14 6.4v15.6M18 6.4v15.6" stroke="#d99a00" strokeWidth=".9" />
        <path d="M16 27.5c-3.2-1-6.8-4.3-7.6-10.4 2.6 1.4 5 4.4 6.2 8.2M16 27.5c3.2-1 6.8-4.3 7.6-10.4-2.6 1.4-5 4.4-6.2 8.2" fill="#7fd1c2" />
        <path d="M16 27.5v-3" stroke="#7fd1c2" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span className="font-serif text-[19px] font-semibold leading-none">Notamilho</span>
    </span>
  )
}

function Navegacao({ aoNavegar }: { aoNavegar?: () => void }) {
  const { usuario, sair } = useSessao()
  const navegar = useNavigate()
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-5"><Marca /></div>
      <nav aria-label="Principal" className="flex-1 px-3">
        <ul className="flex flex-col gap-1">
          {itens.filter((i) => !('admin' in i) || usuario?.perfil === 'admin').map((i) => (
            <li key={i.para}>
              <Link to={i.para} onClick={aoNavegar} activeOptions={{ exact: 'exato' in i }}
                className="flex h-11 items-center gap-3 rounded-md px-3 text-[15px] text-[#d7ebef] hover:bg-petroleo-600/60 hover:text-white data-[status=active]:bg-petroleo-600 data-[status=active]:shadow-[inset_3px_0_0_#ffc93c] data-[status=active]:font-semibold data-[status=active]:text-white focus-visible:outline-sol-400">
                <i.icone className="size-[18px]" aria-hidden />{i.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <SeletorTema />
      {usuario && (
        <div className="border-t border-petroleo-600 p-4">
          <p className="truncate font-medium text-white">{usuario.nome}</p>
          <p className="truncate text-[13px] text-[#cfe6ea]">{perfis[usuario.perfil].rotulo} · {usuario.email}</p>
          <button type="button" onClick={async () => { await sair(); navegar({ to: '/entrar' }) }}
            className="mt-3 flex h-10 w-full items-center gap-2 rounded-md px-2 text-[14px] text-[#eef7f9] hover:bg-petroleo-600/60 focus-visible:outline-sol-400">
            <LogOut className="size-4" aria-hidden />Sair
          </button>
        </div>
      )}
    </div>
  )
}

function SeletorTema() {
  const { tema } = useTema()
  const opcoes: [Tema, string, typeof Sun][] = [['claro', 'Claro', Sun], ['escuro', 'Escuro', Moon], ['sistema', 'Sistema', Monitor]]
  return (
    <div role="radiogroup" aria-label="Tema" className="mx-3 mb-3 grid grid-cols-3 gap-1 rounded-md bg-petroleo-800 p-1">
      {opcoes.map(([v, r, I]) => (
        <button key={v} type="button" role="radio" aria-checked={tema === v} onClick={() => definirTema(v)}
          className={cx('flex h-9 items-center justify-center gap-1 rounded text-[12px] focus-visible:outline-sol-400', tema === v ? 'bg-petroleo-600 font-semibold text-white' : 'text-[#cfe6ea] hover:text-white')}>
          <I className="size-3.5" aria-hidden />{r}
        </button>
      ))}
    </div>
  )
}

export function Shell() {
  const [aberto, setAberto] = useState(false)
  const caminho = useRouterState({ select: (s) => s.location.pathname })
  useEffect(() => setAberto(false), [caminho])
  useEffect(() => {
    if (!aberto) return
    const fechar = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    window.addEventListener('keydown', fechar)
    return () => window.removeEventListener('keydown', fechar)
  }, [aberto])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-sol-400 focus:px-4 focus:py-2 focus:font-semibold focus:text-sol-900">
        Pular para o conteúdo
      </a>
      <aside className="sticky top-0 hidden h-dvh bg-petroleo-700 text-white lg:block"><Navegacao /></aside>

      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-petroleo-800 bg-petroleo-700 px-3 text-white lg:hidden">
        <Marca />
        <Botao variante="fantasma" className="text-white hover:bg-petroleo-600" aria-label="Abrir menu" aria-expanded={aberto} aria-controls="menu-movel" onClick={() => setAberto(true)}>
          <Menu className="size-6" aria-hidden />
        </Botao>
      </div>
      {aberto && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/55" onClick={() => setAberto(false)} />
          <div id="menu-movel" className="absolute inset-y-0 left-0 w-[min(300px,85vw)] bg-petroleo-700 text-white shadow-pop">
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar menu" className="absolute right-2 top-3 grid size-11 place-items-center rounded-md hover:bg-petroleo-600">
              <X className="size-5" aria-hidden />
            </button>
            <Navegacao aoNavegar={() => setAberto(false)} />
          </div>
        </div>
      )}

      <main id="conteudo" tabIndex={-1} className={cx('mx-auto w-full max-w-[1240px] px-4 pb-16 pt-6 sm:px-6 lg:px-10 lg:pt-10 focus:outline-none')}>
        <Outlet />
      </main>
    </div>
  )
}
