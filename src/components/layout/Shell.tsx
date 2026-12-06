import { Link, Outlet, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, FolderKanban, Home, Menu, Monitor, Moon, ScrollText, Settings, Sun, Trophy, X } from 'lucide-react'
import { definirTema, useTema, type Tema } from '@/lib/tema'
import { useEffect, useState } from 'react'
import * as api from '@/lib/api'
import { Botao, cx } from '@/components/ui'

const itens = [
  { para: '/', rotulo: 'Início', icone: Home, exato: true },
  { para: '/projetos', rotulo: 'Projetos', icone: FolderKanban },
  { para: '/avaliacoes', rotulo: 'Avaliações', icone: ClipboardCheck },
  { para: '/ranking', rotulo: 'Ranking', icone: Trophy },
  { para: '/rubricas', rotulo: 'Rubricas', icone: ScrollText },
  { para: '/configuracoes', rotulo: 'Configurações', icone: Settings },
] as const

export function Marca({ claro = true }: { claro?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="8" fill={claro ? '#175f6e' : '#0f4c5c'} />
        <g fill="#7fd1c2"><circle cx="7" cy="8" r="1" /><circle cx="11.5" cy="5" r=".7" /><circle cx="25" cy="24" r=".8" /></g>
        <g transform="rotate(40 16 16) translate(16 15.4) scale(1.08) translate(-16 -16)">
          <path d="M14 21.4h4c0 3-1 5.4-2 7.4-1-2-2-4.4-2-7.4z" fill="#ff8a3d" />
          <path d="M15 21.4h2c0 1.9-.4 3.4-1 4.7-.6-1.3-1-2.8-1-4.7z" fill="#ffc93c" />
          <path d="M12.6 14.6 8.8 19.8v2.4l3.8-2.2zM19.4 14.6l3.8 5.2v2.4l-3.8-2.2z" fill="#ffc93c" />
          <path d="M16 3.6c3 1.9 4.4 5.6 4.1 10.6l-.6 6.4h-7l-.6-6.4C11.6 9.2 13 5.5 16 3.6z" fill="#f7f5ef" />
          <path d="M16 3.6c1.5.95 2.6 2.4 3.3 4.2h-6.6c.7-1.8 1.8-3.25 3.3-4.2z" fill="#ffc93c" />
          <circle cx="16" cy="12.2" r="2.3" fill="#175f6e" stroke="#7fd1c2" strokeWidth="1" />
          <path d="M13.3 20.6h5.4v1.2h-5.4z" fill="#7fd1c2" />
        </g>
      </svg>
      <span className="font-serif text-[19px] font-semibold leading-none">Ideathon</span>
    </span>
  )
}

function Navegacao({ aoNavegar }: { aoNavegar?: () => void }) {
  const nome = useQuery({ queryKey: ['avaliador'], queryFn: api.obterAvaliador })
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-5"><Marca /></div>
      <nav aria-label="Principal" className="flex-1 px-3">
        <ul className="flex flex-col gap-1">
          {itens.map((i) => (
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
      <div className="border-t border-petroleo-600 p-4">
        <p className="truncate text-[13px] text-[#cfe6ea]">Avaliando como</p>
        <Link to="/configuracoes" onClick={aoNavegar} className="block truncate font-medium text-white hover:underline focus-visible:outline-sol-400">
          {nome.data || 'Informe seu nome'}
        </Link>
      </div>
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
