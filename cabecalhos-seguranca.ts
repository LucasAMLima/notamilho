/**
 * Cabeçalhos HTTP de segurança: fonte única.
 *
 * - `vite preview` envia estes cabeçalhos (dá para testar localmente).
 * - `vite build` gera `dist/_headers` (Netlify, Cloudflare Pages).
 * - Para Vercel, nginx ou outro servidor, veja `docs/SEGURANCA.md`.
 * O `npm run dev` NÃO usa a CSP, porque o recarregamento do Vite injeta scripts inline.
 */
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  // sonner, Radix e estilos dinâmicos (style={...}) usam estilo inline; scripts inline continuam proibidos.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // TODO(backend): incluir aqui a origem da API (ex.: https://<projeto>.supabase.co e wss://<projeto>.supabase.co)
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  'upgrade-insecure-requests',
].join('; ')

export const CABECALHOS: Record<string, string> = {
  'Content-Security-Policy': CSP,
  // Só tem efeito em HTTPS. Sem "preload" até o domínio definitivo estar estável (decisão do responsável).
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=(), browsing-topics=()',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Robots-Tag': 'noindex, nofollow',
}

/** Formato `_headers` (Netlify / Cloudflare Pages). */
export function arquivoHeaders(): string {
  return ['/*', ...Object.entries(CABECALHOS).map(([k, v]) => `  ${k}: ${v}`), ''].join('\n')
}
