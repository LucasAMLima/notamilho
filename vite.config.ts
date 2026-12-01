import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { CABECALHOS, arquivoHeaders } from './cabecalhos-seguranca'

/** Gera dist/_headers a partir de cabecalhos-seguranca.ts. */
function cabecalhosDeSeguranca(): Plugin {
  return {
    name: 'cabecalhos-de-seguranca',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: '_headers', source: arquivoHeaders() })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cabecalhosDeSeguranca()],
  resolve: { alias: { '@': '/src' } },
  // Fontes nunca viram data: URI (a CSP só aceita fontes do próprio site).
  build: { sourcemap: false, assetsInlineLimit: (arquivo) => (/\.(woff2?|ttf|otf)$/.test(arquivo) ? false : undefined) },
  server: { headers: { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' } },
  preview: { headers: CABECALHOS },
})
