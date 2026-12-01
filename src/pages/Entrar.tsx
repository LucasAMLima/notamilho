import { useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { useSessao } from '@/lib/sessao'
import { Botao, Campo, Entrada, useTitulo } from '@/components/ui'
import { Marca } from '@/components/layout/Shell'

export function Entrar() {
  useTitulo('Entrar')
  const { entrar } = useSessao()
  const navegar = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erros, setErros] = useState<{ email?: string; senha?: string; geral?: string }>({})
  const [ocupado, setOcupado] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const novos: typeof erros = {}
    if (!/^\S+@\S+\.\S+$/.test(email)) novos.email = 'Digite um e-mail válido, como nome@escola.pr.gov.br'
    if (!senha) novos.senha = 'Digite sua senha'
    setErros(novos)
    if (Object.keys(novos).length) return
    setOcupado(true)
    try {
      const u = await entrar(email, senha)
      navegar({ to: u.trocarSenha ? '/trocar-senha' : '/' })
    } catch (err) {
      setErros({ geral: err instanceof Error ? err.message : 'Não foi possível entrar.' })
    } finally { setOcupado(false) }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="relative hidden overflow-hidden bg-petroleo-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Marca />
        <div className="relative z-10 max-w-md">
          <p className="font-serif text-[40px] leading-[1.08]">Cada projeto corrigido com a mesma régua.</p>
          <p className="mt-4 text-[#cfe6ea]">Cadastre os trabalhos dos estudantes, peça uma primeira leitura à IA e revise critério por critério com a rubrica oficial.</p>
        </div>
        <svg className="absolute -bottom-10 -right-10 w-[420px] opacity-90" viewBox="0 0 400 400" aria-hidden>
          {Array.from({ length: 7 }, (_, i) => (
            <g key={i} transform={`translate(${40 + i * 52} ${400 - (i % 3) * 30}) rotate(${-8 + i * 3})`}>
              <path d="M0 0V-190" stroke="#ffc93c" strokeWidth="3" />
              {Array.from({ length: 6 }, (_, k) => (
                <g key={k} transform={`translate(0 ${-80 - k * 20})`}>
                  <ellipse cx="-9" cy="0" rx="9" ry="4.5" transform="rotate(-35)" fill="#ffc93c" opacity={0.6 + k * 0.06} />
                  <ellipse cx="9" cy="0" rx="9" ry="4.5" transform="rotate(35)" fill="#ffe08a" opacity={0.6 + k * 0.06} />
                </g>
              ))}
            </g>
          ))}
        </svg>
        <p className="relative z-10 text-sm text-[#cfe6ea]">Acesso restrito à equipe de avaliação.</p>
      </section>

      <section className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-petroleo-700 lg:hidden"><Marca claro={false} /></div>
          <h1 className="text-[32px]">Entrar</h1>
          <p className="mt-2 text-cinza-600">Use o e-mail cadastrado pela coordenação. Não há cadastro aberto.</p>
          <form onSubmit={enviar} noValidate className="mt-8 flex flex-col gap-5">
            {erros.geral && <p role="alert" className="rounded-md border border-erro-600/30 bg-erro-50 px-3 py-2.5 text-[14px] font-medium text-erro-700">{erros.geral}</p>}
            <Campo rotulo="E-mail" erro={erros.email}>
              {(p) => <Entrada {...p} type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Campo>
            <Campo rotulo="Senha" erro={erros.senha}>
              {(p) => <Entrada {...p} type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}
            </Campo>
            <Botao type="submit" carregando={ocupado} className="mt-1 w-full">Entrar</Botao>
          </form>
          <div className="mt-8 rounded-md bg-sol-100 px-4 py-3 text-[14px] text-sol-900">
            <p className="font-semibold">Demonstração</p>
            <p>Admin: coordenacao@exemplo.org · senha agrinho123</p>
            <p>Primeiro acesso: nova@exemplo.org · senha temporaria1</p>
          </div>
        </div>
      </section>
    </main>
  )
}
