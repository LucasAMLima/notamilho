import { useNavigate } from '@tanstack/react-router'
import { Check, Circle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { useSessao } from '@/lib/sessao'
import { Botao, Campo, Entrada, useTitulo } from '@/components/ui'
import { Marca } from '@/components/layout/Shell'
import { problemaNaSenha, SENHA_MIN } from '@/lib/seguranca'

export function TrocarSenha() {
  useTitulo('Criar nova senha')
  const { usuario, atualizar } = useSessao()
  const navegar = useNavigate()
  const [senha, setSenha] = useState('')
  const [conf, setConf] = useState('')
  const [tentou, setTentou] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const regras = [
    { ok: senha.length >= SENHA_MIN, texto: `Pelo menos ${SENHA_MIN} caracteres` },
    { ok: senha.length >= SENHA_MIN && !problemaNaSenha(senha, usuario?.email), texto: 'Não é uma senha comum nem contém seu e-mail' },
    { ok: senha.length > 0 && senha === conf, texto: 'As duas senhas são iguais' },
  ]

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setTentou(true)
    if (!regras.every((r) => r.ok)) return
    setOcupado(true)
    try {
      await api.trocarSenha(senha)
      atualizar()
      toast.success('Senha criada. Bem-vindo!')
      navegar({ to: '/' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível trocar a senha.')
    } finally { setOcupado(false) }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-petroleo-700"><Marca claro={false} /></div>
        <h1 className="text-[30px]">Crie sua senha</h1>
        <p className="mt-2 text-cinza-600">Olá{usuario ? `, ${usuario.nome.split(' ')[0]}` : ''}. Sua senha atual é temporária. Escolha uma nova para continuar.</p>
        <form onSubmit={enviar} noValidate className="mt-8 flex flex-col gap-5">
          <Campo rotulo="Nova senha" erro={tentou ? problemaNaSenha(senha, usuario?.email) : null}>
            {(p) => <Entrada {...p} type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />}
          </Campo>
          <Campo rotulo="Confirme a nova senha" erro={tentou && !regras[2].ok ? 'As senhas não são iguais' : null}>
            {(p) => <Entrada {...p} type="password" autoComplete="new-password" value={conf} onChange={(e) => setConf(e.target.value)} />}
          </Campo>
          <ul className="flex flex-col gap-1.5 text-[14px]" aria-label="Requisitos da senha">
            {regras.map((r) => (
              <li key={r.texto} className={r.ok ? 'flex items-center gap-2 text-sucesso-700' : 'flex items-center gap-2 text-cinza-600'}>
                {r.ok ? <Check className="size-4" aria-hidden /> : <Circle className="size-4" aria-hidden />}
                {r.texto}<span className="sr-only">{r.ok ? ' (atendido)' : ' (pendente)'}</span>
              </li>
            ))}
          </ul>
          <Botao type="submit" carregando={ocupado}>Salvar e continuar</Botao>
        </form>
      </div>
    </main>
  )
}
