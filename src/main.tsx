import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'sonner'
import { ProvedorSessao } from '@/lib/sessao'
import { aplicarTema, useTema } from '@/lib/tema'
import { router } from './router'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/literata/opsz.css'
import './styles/app.css'

aplicarTema()

function Avisos() {
  const { escuro } = useTema()
  return <Toaster theme={escuro ? 'dark' : 'light'} position="bottom-right" closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }} />
}

const cliente = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } } })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <ProvedorSessao>
        <RouterProvider router={router} />
        <Avisos />
      </ProvedorSessao>
    </QueryClientProvider>
  </StrictMode>,
)
