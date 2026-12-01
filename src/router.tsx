import { createHashHistory, lazyRouteComponent, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { Shell } from '@/components/layout/Shell'
import { usuarioDaSessao } from '@/lib/api'
import { validarBusca } from '@/lib/filtros'
import { Entrar } from '@/pages/Entrar'
import { NaoEncontrado } from '@/pages/NaoEncontrado'

const Avaliacoes = lazyRouteComponent(() => import('@/pages/Avaliacoes'), 'Avaliacoes')
const Historico = lazyRouteComponent(() => import('@/pages/Historico'), 'Historico')
const Inicio = lazyRouteComponent(() => import('@/pages/Inicio'), 'Inicio')
const ProjetoDetalhe = lazyRouteComponent(() => import('@/pages/ProjetoDetalhe'), 'ProjetoDetalhe')
const Projetos = lazyRouteComponent(() => import('@/pages/Projetos'), 'Projetos')
const Revisar = lazyRouteComponent(() => import('@/pages/Revisar'), 'Revisar')
const RubricaEditar = lazyRouteComponent(() => import('@/pages/RubricaEditar'), 'RubricaEditar')
const RubricaNova = lazyRouteComponent(() => import('@/pages/RubricaNova'), 'RubricaNova')
const RubricaVer = lazyRouteComponent(() => import('@/pages/RubricaVer'), 'RubricaVer')
const Rubricas = lazyRouteComponent(() => import('@/pages/Rubricas'), 'Rubricas')
const TrocarSenha = lazyRouteComponent(() => import('@/pages/TrocarSenha'), 'TrocarSenha')
const Usuarios = lazyRouteComponent(() => import('@/pages/Usuarios'), 'Usuarios')
const ProjetoNovo = lazyRouteComponent(() => import('@/pages/ProjetoForm'), 'ProjetoNovo')
const ProjetoEditar = lazyRouteComponent(() => import('@/pages/ProjetoForm'), 'ProjetoEditar')

const raiz = createRootRoute({ component: Outlet, notFoundComponent: NaoEncontrado })

const entrar = createRoute({
  getParentRoute: () => raiz, path: '/entrar', component: Entrar,
  beforeLoad: () => { if (usuarioDaSessao()) throw redirect({ to: '/' }) },
})
// Rota antiga do site original
const auth = createRoute({ getParentRoute: () => raiz, path: '/auth', beforeLoad: () => { throw redirect({ to: '/entrar' }) } })

const trocarSenha = createRoute({
  getParentRoute: () => raiz, path: '/trocar-senha', component: TrocarSenha,
  beforeLoad: () => { if (!usuarioDaSessao()) throw redirect({ to: '/entrar' }) },
})

const logado = createRoute({
  getParentRoute: () => raiz, id: 'logado', component: Shell,
  beforeLoad: () => {
    const u = usuarioDaSessao()
    if (!u) throw redirect({ to: '/entrar' })
    if (u.trocarSenha) throw redirect({ to: '/trocar-senha' })
  },
})
const soAdmin = () => { if (usuarioDaSessao()?.perfil !== 'admin') throw redirect({ to: '/' }) }
const soEditor = () => { if (usuarioDaSessao()?.perfil === 'visualizador') throw redirect({ to: '/' }) }

const r = (path: string, component: Parameters<typeof createRoute>[0]['component'], beforeLoad?: () => void) =>
  createRoute({ getParentRoute: () => logado, path, component, beforeLoad })

const arvore = raiz.addChildren([
  entrar, auth, trocarSenha,
  logado.addChildren([
    r('/', Inicio),
    createRoute({ getParentRoute: () => logado, path: '/projetos', component: Projetos, validateSearch: validarBusca }),
    r('/projetos/novo', ProjetoNovo, soEditor),
    r('/projetos/$id', ProjetoDetalhe),
    r('/projetos/$id/editar', ProjetoEditar, soEditor),
    createRoute({ getParentRoute: () => logado, path: '/avaliacoes', component: Avaliacoes, validateSearch: validarBusca }),
    r('/avaliacoes/$id/revisar', Revisar),
    r('/avaliacoes/$id/historico', Historico),
    r('/rubricas', Rubricas),
    r('/rubricas/nova', RubricaNova, soAdmin),
    createRoute({ getParentRoute: () => logado, path: '/rubricas/novo', beforeLoad: () => { throw redirect({ to: '/rubricas/nova' }) } }),
    r('/rubricas/$id', RubricaVer),
    r('/rubricas/$id/editar', RubricaEditar, soAdmin),
    r('/usuarios', Usuarios, soAdmin),
  ]),
])

// VITE_HASH=1 gera uma versão de demonstração que roda em hospedagem estática sem reescrita de rotas
export const router = createRouter({ routeTree: arvore, history: import.meta.env.VITE_HASH ? createHashHistory() : undefined, defaultPreload: 'intent', scrollRestoration: true })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
