import { createHashHistory, lazyRouteComponent, createRootRoute, createRoute, createRouter, Outlet, redirect } from '@tanstack/react-router'
import { Shell } from '@/components/layout/Shell'
import { validarBusca } from '@/lib/filtros'
import { NaoEncontrado } from '@/pages/NaoEncontrado'

const Avaliacoes = lazyRouteComponent(() => import('@/pages/Avaliacoes'), 'Avaliacoes')
const Historico = lazyRouteComponent(() => import('@/pages/Historico'), 'Historico')
const Inicio = lazyRouteComponent(() => import('@/pages/Inicio'), 'Inicio')
const ProjetoDetalhe = lazyRouteComponent(() => import('@/pages/ProjetoDetalhe'), 'ProjetoDetalhe')
const Ranking = lazyRouteComponent(() => import('@/pages/Ranking'), 'Ranking')
const Projetos = lazyRouteComponent(() => import('@/pages/Projetos'), 'Projetos')
const Revisar = lazyRouteComponent(() => import('@/pages/Revisar'), 'Revisar')
const RubricaEditar = lazyRouteComponent(() => import('@/pages/RubricaEditar'), 'RubricaEditar')
const RubricaNova = lazyRouteComponent(() => import('@/pages/RubricaNova'), 'RubricaNova')
const RubricaVer = lazyRouteComponent(() => import('@/pages/RubricaVer'), 'RubricaVer')
const Rubricas = lazyRouteComponent(() => import('@/pages/Rubricas'), 'Rubricas')
const Configuracoes = lazyRouteComponent(() => import('@/pages/Configuracoes'), 'Configuracoes')
const ProjetoNovo = lazyRouteComponent(() => import('@/pages/ProjetoForm'), 'ProjetoNovo')
const ProjetoEditar = lazyRouteComponent(() => import('@/pages/ProjetoForm'), 'ProjetoEditar')

const raiz = createRootRoute({ component: Outlet, notFoundComponent: NaoEncontrado })

// Sem login: o programa abre direto no painel.
const painel = createRoute({ getParentRoute: () => raiz, id: 'painel', component: Shell })

const r = (path: string, component: Parameters<typeof createRoute>[0]['component']) =>
  createRoute({ getParentRoute: () => painel, path, component })

const arvore = raiz.addChildren([
  // Rotas antigas do site (login) levam ao início.
  createRoute({ getParentRoute: () => raiz, path: '/entrar', beforeLoad: () => { throw redirect({ to: '/' }) } }),
  painel.addChildren([
    r('/', Inicio),
    createRoute({ getParentRoute: () => painel, path: '/projetos', component: Projetos, validateSearch: validarBusca }),
    r('/projetos/novo', ProjetoNovo),
    r('/projetos/$id', ProjetoDetalhe),
    r('/projetos/$id/editar', ProjetoEditar),
    createRoute({ getParentRoute: () => painel, path: '/avaliacoes', component: Avaliacoes, validateSearch: validarBusca }),
    r('/avaliacoes/$id/revisar', Revisar),
    r('/avaliacoes/$id/historico', Historico),
    r('/ranking', Ranking),
    r('/rubricas', Rubricas),
    r('/rubricas/nova', RubricaNova),
    createRoute({ getParentRoute: () => painel, path: '/rubricas/novo', beforeLoad: () => { throw redirect({ to: '/rubricas/nova' }) } }),
    r('/rubricas/$id', RubricaVer),
    r('/rubricas/$id/editar', RubricaEditar),
    r('/configuracoes', Configuracoes),
  ]),
])

// VITE_HASH=1: rotas com # (útil para abrir o build direto de um arquivo)
export const router = createRouter({ routeTree: arvore, history: import.meta.env.VITE_HASH ? createHashHistory() : undefined, defaultPreload: 'intent', scrollRestoration: true })

declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}
