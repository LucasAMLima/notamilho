import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { KeyRound, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { dataCurta, perfis } from '@/lib/rotulos'
import { useSessao } from '@/lib/sessao'
import type { Perfil, Usuario } from '@/lib/types'
import { Botao, Cabecalho, Campo, Cartao, Dialogo, Entrada, Erro, EsqueletoLista, Selecao, Selo, useTitulo } from '@/components/ui'
import { problemaNaSenha, SENHA_MIN } from '@/lib/seguranca'

export function Usuarios() {
  useTitulo('Usuários')
  const { usuario: eu } = useSessao()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['usuarios'], queryFn: api.listarUsuarios })
  const [novo, setNovo] = useState(false)
  const [reset, setReset] = useState<Usuario | null>(null)
  const [troca, setTroca] = useState<{ u: Usuario; p: Perfil } | null>(null)
  const perfil = useMutation({
    mutationFn: ({ id, p }: { id: string; p: Perfil }) => api.alterarPerfil(id, p),
    onSuccess: (_, v) => { qc.invalidateQueries({ queryKey: ['usuarios'] }); toast.success(`Perfil alterado para ${perfis[v.p].rotulo}.`) },
    onError: (e) => { qc.invalidateQueries({ queryKey: ['usuarios'] }); toast.error(e instanceof Error ? e.message : 'Erro') },
  })

  return (
    <>
      <Cabecalho titulo="Usuários" subtitulo={q.data ? `${q.data.length} pessoas com acesso` : 'Carregando…'}
        acoes={<Botao onClick={() => setNovo(true)}><UserPlus className="size-4" aria-hidden />Novo usuário</Botao>} />
      <Cartao>
        {q.isPending ? <EsqueletoLista /> : q.isError ? <Erro erro={q.error} tentarDeNovo={() => q.refetch()} /> : (
          <>
            <table className="hidden w-full text-[14px] md:table">
              <caption className="sr-only">Usuários</caption>
              <thead className="bg-cinza-50 text-left text-cinza-600"><tr>
                <th scope="col" className="px-4 py-2.5 font-medium">Nome</th><th scope="col" className="px-4 py-2.5 font-medium">Perfil</th>
                <th scope="col" className="px-4 py-2.5 font-medium">Desde</th><th scope="col" className="px-4 py-2.5"><span className="sr-only">Ações</span></th>
              </tr></thead>
              <tbody>
                {q.data.map((u) => (
                  <tr key={u.id} className="border-t border-cinza-200">
                    <td className="px-4 py-3"><span className="font-semibold">{u.nome}</span>{u.id === eu?.id && <span className="text-cinza-600"> (você)</span>}<div className="text-[13px] text-cinza-600">{u.email}</div>
                      {u.trocarSenha && <Selo tom="aviso" className="mt-1">Precisa trocar a senha</Selo>}</td>
                    <td className="px-4 py-3 w-56"><SeletorPerfil u={u} disabled={perfil.isPending} aoMudar={(p) => setTroca({ u, p })} /></td>
                    <td className="px-4 py-3 whitespace-nowrap text-cinza-600">{dataCurta(u.criadoEm)}</td>
                    <td className="px-4 py-3 text-right"><Botao variante="fantasma" tamanho="sm" onClick={() => setReset(u)}><KeyRound className="size-4" aria-hidden />Resetar senha<span className="sr-only"> de {u.nome}</span></Botao></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-cinza-200 md:hidden">
              {q.data.map((u) => (
                <li key={u.id} className="grid gap-2 px-4 py-4">
                  <div><p className="font-semibold">{u.nome}</p><p className="text-[13px] text-cinza-600 break-all">{u.email}</p></div>
                  {u.trocarSenha && <Selo tom="aviso" className="justify-self-start">Precisa trocar a senha</Selo>}
                  <SeletorPerfil u={u} disabled={perfil.isPending} aoMudar={(p) => setTroca({ u, p })} />
                  <Botao variante="secundario" tamanho="sm" className="justify-self-start" onClick={() => setReset(u)}><KeyRound className="size-4" aria-hidden />Resetar senha</Botao>
                </li>
              ))}
            </ul>
          </>
        )}
      </Cartao>
      <Dialogo aberto={!!troca} aoMudar={(v) => !v && setTroca(null)} titulo="Trocar perfil?"
        descricao={troca ? <><strong>{troca.u.nome}</strong> passa de {perfis[troca.u.perfil].rotulo} para {perfis[troca.p].rotulo}. {perfis[troca.p].descricao}.</> : ''}
        rodape={<>
          <Botao variante="secundario" onClick={() => setTroca(null)}>Cancelar</Botao>
          <Botao carregando={perfil.isPending} onClick={() => troca && perfil.mutate({ id: troca.u.id, p: troca.p }, { onSettled: () => setTroca(null) })}>Trocar para {troca ? perfis[troca.p].rotulo : ''}</Botao>
        </>} />
      <NovoUsuario aberto={novo} aoMudar={setNovo} />
      <ResetarSenha u={reset} aoFechar={() => setReset(null)} />
    </>
  )
}

function SeletorPerfil({ u, aoMudar, disabled }: { u: Usuario; aoMudar: (p: Perfil) => void; disabled?: boolean }) {
  return (
    <>
      <label htmlFor={`perfil-${u.id}`} className="sr-only">Perfil de {u.nome}</label>
      <Selecao id={`perfil-${u.id}`} className="h-10" value={u.perfil} disabled={disabled} onChange={(e) => aoMudar(e.target.value as Perfil)}>
        {Object.entries(perfis).map(([k, p]) => <option key={k} value={k}>{p.rotulo}</option>)}
      </Selecao>
    </>
  )
}

function NovoUsuario({ aberto, aoMudar }: { aberto: boolean; aoMudar: (v: boolean) => void }) {
  const qc = useQueryClient()
  const [v, setV] = useState({ nome: '', email: '', senha: '', perfil: 'avaliador' as Perfil })
  const [erros, setErros] = useState<Record<string, string>>({})
  const criar = useMutation({
    mutationFn: () => api.criarUsuario(v),
    onSuccess: (u) => { qc.invalidateQueries({ queryKey: ['usuarios'] }); toast.success(`${u.nome} criado. A senha deverá ser trocada no primeiro acesso.`); aoMudar(false); setV({ nome: '', email: '', senha: '', perfil: 'avaliador' }) },
    onError: (e) => setErros({ geral: e instanceof Error ? e.message : 'Erro' }),
  })
  function enviar(e: FormEvent) {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (!v.nome.trim()) er.nome = 'Informe o nome'
    if (!/^\S+@\S+\.\S+$/.test(v.email)) er.email = 'E-mail inválido'
    const ps = problemaNaSenha(v.senha, v.email)
    if (ps) er.senha = ps
    setErros(er)
    if (!Object.keys(er).length) criar.mutate()
  }
  return (
    <Dialogo aberto={aberto} aoMudar={aoMudar} titulo="Novo usuário" descricao="A pessoa entra com a senha temporária e precisa trocá-la no primeiro acesso.">
      <form id="form-usuario" onSubmit={enviar} noValidate className="grid gap-4">
        {erros.geral && <p role="alert" className="rounded-md bg-erro-50 px-3 py-2 text-[14px] text-erro-700">{erros.geral}</p>}
        <Campo rotulo="Nome" obrigatorio erro={erros.nome}>{(p) => <Entrada {...p} value={v.nome} onChange={(e) => setV({ ...v, nome: e.target.value })} />}</Campo>
        <Campo rotulo="E-mail" obrigatorio erro={erros.email}>{(p) => <Entrada {...p} type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />}</Campo>
        <Campo rotulo="Senha temporária" obrigatorio erro={erros.senha} dica={`Pelo menos ${SENHA_MIN} caracteres, sem senhas comuns`}>{(p) => <Entrada {...p} type="text" autoComplete="off" value={v.senha} onChange={(e) => setV({ ...v, senha: e.target.value })} />}</Campo>
        <Campo rotulo="Perfil" dica={perfis[v.perfil].descricao}>{(p) => (
          <Selecao {...p} value={v.perfil} onChange={(e) => setV({ ...v, perfil: e.target.value as Perfil })}>
            {Object.entries(perfis).map(([k, x]) => <option key={k} value={k}>{x.rotulo}</option>)}
          </Selecao>
        )}</Campo>
        <div className="flex justify-end gap-2 pt-2"><Botao variante="secundario" onClick={() => aoMudar(false)}>Cancelar</Botao><Botao type="submit" carregando={criar.isPending}>Criar usuário</Botao></div>
      </form>
    </Dialogo>
  )
}

function ResetarSenha({ u, aoFechar }: { u: Usuario | null; aoFechar: () => void }) {
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const qc = useQueryClient()
  const m = useMutation({
    mutationFn: () => api.resetarSenha(u!.id, senha),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['usuarios'] }); toast.success(`Senha de ${u!.nome} redefinida.`); setSenha(''); aoFechar() },
    onError: (e) => setErro(e instanceof Error ? e.message : 'Erro'),
  })
  return (
    <Dialogo aberto={!!u} aoMudar={(v) => { if (!v) { aoFechar(); setSenha(''); setErro(null) } }} titulo="Resetar senha" descricao={u ? `${u.nome} vai precisar criar uma nova senha no próximo acesso.` : ''}
      rodape={<><Botao variante="secundario" onClick={aoFechar}>Cancelar</Botao><Botao onClick={() => { const ps = problemaNaSenha(senha, u?.email); if (ps) setErro(ps); else m.mutate() }} carregando={m.isPending}>Redefinir senha</Botao></>}>
      <Campo rotulo="Nova senha temporária" erro={erro} dica={`Pelo menos ${SENHA_MIN} caracteres, sem senhas comuns`}>{(p) => <Entrada {...p} autoComplete="off" value={senha} onChange={(e) => setSenha(e.target.value)} />}</Campo>
    </Dialogo>
  )
}
