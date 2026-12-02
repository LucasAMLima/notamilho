import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import * as api from '@/lib/api'
import { ponte } from '@/lib/armazenamento'
import { aplicarTema, useTema } from '@/lib/tema'
import { PrimeiraAbertura } from '@/pages/PrimeiraAbertura'
import { router } from './router'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import './styles/app.css'

aplicarTema()

function Avisos() {
  const { escuro } = useTema()
  return <Toaster theme={escuro ? 'dark' : 'light'} position="bottom-right" closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }} />
}

const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } })
const raiz = createRoot(document.getElementById('root')!)

function abrirApp() {
  raiz.render(
    <StrictMode>
      <QueryClientProvider client={cliente}>
        <RouterProvider router={router} />
        <Avisos />
      </QueryClientProvider>
    </StrictMode>,
  )
}

function pedirPasta(erro?: string) {
  raiz.render(<StrictMode><PrimeiraAbertura aoConcluir={abrirApp} erro={erro} /></StrictMode>)
}

async function iniciar() {
  const pasta = await ponte.pastaAtual().catch(() => null)
  if (!pasta) return pedirPasta()
  try {
    await api.carregarDados()
    abrirApp()
  } catch (e) {
    pedirPasta(e instanceof Error ? e.message : 'Não consegui abrir a pasta de dados.')
  }
}
iniciar()
