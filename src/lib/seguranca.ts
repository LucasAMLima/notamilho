/**
 * Regras de segurança compartilhadas entre a tela e a camada de dados.
 *
 * A camada de dados (`api.ts`) chama estas funções de novo antes de gravar,
 * como faria um servidor: validação na tela é só conforto para quem usa.
 * Ao ligar o backend real, as mesmas regras precisam existir no servidor
 * (funções de servidor / políticas RLS), porque tudo que roda no navegador
 * pode ser contornado.
 */

/* ---------------- Links ---------------- */

/**
 * Aceita só endereços https de repositório em github.com
 * (https://github.com/usuario/projeto[/...]). Bloqueia javascript:, data:,
 * http:, outros hosts, usuário/senha na URL e portas.
 */
export function linkGithubValido(bruto: string): boolean {
  let u: URL
  try { u = new URL(bruto.trim()) } catch { return false }
  if (u.protocol !== 'https:' || u.hostname !== 'github.com' || u.port || u.username || u.password) return false
  const partes = u.pathname.split('/').filter(Boolean)
  return partes.length >= 2 && partes.slice(0, 2).every((p) => /^[A-Za-z0-9_.-]{1,100}$/.test(p))
}

/** Devolve o link só se ele for seguro para virar `href`; senão, `undefined`. */
export function hrefSeguro(bruto: string | null | undefined): string | undefined {
  return bruto && linkGithubValido(bruto) ? new URL(bruto.trim()).href : undefined
}

/* ---------------- Senhas ---------------- */

export const SENHA_MIN = 8
export const SENHA_MAX = 128

/** Senhas mais comuns e as óbvias para este app. O backend real deve checar também contra vazamentos (HIBP). */
const COMUNS = new Set([
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', 'password', 'password1',
  'senha123', 'senha1234', 'qwerty123', 'abc12345', 'abcd1234', 'iloveyou', 'admin123', 'mudar123',
  'agrinho', 'agrinho1', 'agrinho123', 'agrinho2026', 'notamilho', 'temporaria', 'temporaria1',
])

/** Mensagem do primeiro problema da senha, ou null se estiver ok. */
export function problemaNaSenha(senha: string, email?: string): string | null {
  if (senha.length < SENHA_MIN) return `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`
  if (senha.length > SENHA_MAX) return `A senha pode ter no máximo ${SENHA_MAX} caracteres.`
  const baixa = senha.toLowerCase()
  if (COMUNS.has(baixa)) return 'Essa senha é muito comum. Escolha outra.'
  if (/^(.)\1+$/.test(senha)) return 'A senha não pode ser um caractere repetido.'
  const usuario = email?.split('@')[0]?.toLowerCase()
  if (usuario && usuario.length >= 3 && baixa.includes(usuario)) return 'A senha não pode conter o seu e-mail.'
  return null
}

/* ---------------- Tentativas de login ---------------- */

const MAX_FALHAS = 5
const BLOQUEIO_MS = 60_000
const falhas = new Map<string, { n: number; ate: number }>()

/**
 * Limita tentativas de login por e-mail (5 erros = 1 minuto de espera).
 * Na demo o controle vive na memória da aba; no backend real ele precisa
 * estar no servidor (por e-mail e por IP), senão não protege nada.
 */
export const tentativasLogin = {
  bloqueadoPor(email: string): number {
    const f = falhas.get(email)
    return f && f.ate > Date.now() ? Math.ceil((f.ate - Date.now()) / 1000) : 0
  },
  falhou(email: string) {
    const f = falhas.get(email) ?? { n: 0, ate: 0 }
    f.n++
    if (f.n >= MAX_FALHAS) { f.ate = Date.now() + BLOQUEIO_MS; f.n = 0 }
    falhas.set(email, f)
  },
  sucesso(email: string) { falhas.delete(email) },
}

/* ---------------- CSV ---------------- */

/**
 * Neutraliza injeção de fórmula em planilhas (CWE-1236): células que começam
 * com = + - @ tab ou CR viram texto quando abertas no Excel/LibreOffice/Sheets.
 * Números de verdade (notas) passam sem mudança.
 */
export function celulaCsv(v: string | number | null | undefined): string {
  let s = String(v ?? '')
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return `"${s.replace(/"/g, '""')}"`
}

/* ---------------- Texto ---------------- */

/** Corta espaços e caracteres de controle e limita o tamanho. */
export function textoLimpo(v: unknown, max: number): string {
  // eslint-disable-next-line no-control-regex
  return String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max)
}
