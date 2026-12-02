import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, FolderOpen, FolderSync, KeyRound, RotateCcw, Scale, Sparkles, Trash2, UserRound } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import * as api from '@/lib/api'
import { noPrograma, ponte } from '@/lib/armazenamento'
import { Botao, Cabecalho, Campo, Cartao, Dialogo, Entrada, useTitulo } from '@/components/ui'
import { SecaoPontos } from '@/components/projeto/SecaoPontos'

const msg = (e: unknown) => (e instanceof Error ? e.message : 'Algo deu errado.')

function Secao({ icone, titulo, texto, children }: { icone: ReactNode; titulo: string; texto?: ReactNode; children: ReactNode }) {
  return (
    <Cartao className="p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-md bg-petroleo-50 text-petroleo-700">{icone}</span>
        <div><h2 className="text-[19px]">{titulo}</h2>{texto && <p className="mt-0.5 text-[14px] text-cinza-600">{texto}</p>}</div>
      </div>
      {children}
    </Cartao>
  )
}

export function Configuracoes() {
  useTitulo('Configurações')
  const qc = useQueryClient()
  const recarregar = async () => { await api.carregarDados(); qc.clear(); await qc.invalidateQueries() }

  /* Nome */
  const nomeAtual = useQuery({ queryKey: ['avaliador'], queryFn: api.obterAvaliador })
  const [nome, setNome] = useState('')
  useEffect(() => { if (nomeAtual.data !== undefined) setNome(nomeAtual.data) }, [nomeAtual.data])
  const salvarNome = useMutation({
    mutationFn: () => api.salvarAvaliador(nome),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['avaliador'] }); toast.success('Nome salvo.') },
    onError: (e) => toast.error(msg(e)),
  })

  /* Pasta */
  const pasta = useQuery({ queryKey: ['pasta'], queryFn: () => ponte.pastaAtual() })
  const trocarPasta = useMutation({
    mutationFn: async () => {
      const r = await ponte.escolherPasta()
      if (!r) return null
      await recarregar()
      return r
    },
    onSuccess: (r) => {
      if (!r) return
      toast.success(r.acao === 'copiou' ? 'Dados copiados para a nova pasta. A pasta antiga ficou como estava.' : r.acao === 'abriu' ? 'Abrimos os dados que já estavam nessa pasta.' : 'Pasta escolhida.')
    },
    onError: (e) => toast.error(msg(e)),
  })

  /* Backup */
  const [confirmarRestaurar, setConfirmarRestaurar] = useState(false)
  const exportar = useMutation({
    mutationFn: () => ponte.exportarBackup(),
    onSuccess: (arq) => arq && toast.success(`Cópia salva em ${arq}`),
    onError: (e) => toast.error(msg(e)),
  })
  const restaurar = useMutation({
    mutationFn: async () => { const ok = await ponte.restaurarBackup(); if (ok) await recarregar(); return ok },
    onSuccess: (ok) => { setConfirmarRestaurar(false); if (ok) toast.success('Cópia de segurança restaurada.') },
    onError: (e) => { setConfirmarRestaurar(false); toast.error(msg(e)) },
  })

  /* IA */
  const temChave = useQuery({ queryKey: ['ia-chave'], queryFn: () => ponte.iaTemChave() })
  const [chave, setChave] = useState('')
  const salvarChave = useMutation({
    mutationFn: (c: string) => ponte.iaSalvarChave(c),
    onSuccess: (tem) => { setChave(''); qc.invalidateQueries({ queryKey: ['ia-chave'] }); toast.success(tem ? 'Chave salva neste computador.' : 'Chave removida.') },
    onError: (e) => toast.error(msg(e)),
  })
  const testar = useMutation({
    mutationFn: () => ponte.iaTestar(),
    onSuccess: () => toast.success('A IA respondeu. Está tudo certo com a chave.'),
    onError: (e) => toast.error(msg(e)),
  })
  const versao = useQuery({ queryKey: ['versao'], queryFn: () => ponte.versao() })

  return (
    <>
      <Cabecalho titulo="Configurações" subtitulo="Tudo aqui vale só para este computador." />
      <div className="grid max-w-3xl gap-5">
        <Secao icone={<UserRound className="size-5" aria-hidden />} titulo="Seu nome" texto="Aparece no histórico de cada avaliação, para saber quem corrigiu.">
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); salvarNome.mutate() }}>
            <Campo rotulo="Nome de quem avalia" className="min-w-64 flex-1">{(p) => <Entrada {...p} value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} />}</Campo>
            <Botao type="submit" carregando={salvarNome.isPending} disabled={nome.trim() === (nomeAtual.data ?? '')}>Salvar</Botao>
          </form>
        </Secao>

        <Secao icone={<Scale className="size-5" aria-hidden />} titulo="Nota e distribuição de pontos" texto="Como os 100 pontos se dividem entre PDF, apresentação (PPT) e vídeo.">
          <SecaoPontos />
        </Secao>

        <Secao icone={<FolderOpen className="size-5" aria-hidden />} titulo="Pasta de dados" texto="Projetos, avaliações, rubricas e as cópias dos PDFs e apresentações ficam nesta pasta, e em nenhum outro lugar. Os vídeos ficam onde estão: o programa guarda só o caminho ou o link.">
          <p className="break-all rounded-md bg-cinza-50 px-3 py-2 font-mono text-[13px]">{pasta.data ?? '…'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Botao variante="secundario" disabled={!noPrograma} onClick={() => ponte.abrirPasta().catch((e) => toast.error(msg(e)))}><FolderOpen className="size-4" aria-hidden />Abrir pasta</Botao>
            <Botao variante="secundario" disabled={!noPrograma} carregando={trocarPasta.isPending} onClick={() => trocarPasta.mutate()}><FolderSync className="size-4" aria-hidden />Trocar de pasta</Botao>
          </div>
          <p className="mt-3 text-[13px] text-cinza-600">Ao trocar: se a pasta nova já tiver dados do Notamilho, eles são abertos; se estiver vazia, os dados atuais são copiados para ela.</p>
        </Secao>

        <Secao icone={<Archive className="size-5" aria-hidden />} titulo="Cópia de segurança" texto="Um arquivo .zip com todos os dados, PDFs e apresentações. Os vídeos não entram (guarde-os à parte). Use para levar tudo para outro computador ou guardar num pendrive.">
          <div className="flex flex-wrap gap-2">
            <Botao variante="secundario" disabled={!noPrograma} carregando={exportar.isPending} onClick={() => exportar.mutate()}><Archive className="size-4" aria-hidden />Salvar cópia de segurança</Botao>
            <Botao variante="secundario" disabled={!noPrograma} onClick={() => setConfirmarRestaurar(true)}><RotateCcw className="size-4" aria-hidden />Restaurar uma cópia</Botao>
          </div>
        </Secao>

        <Secao icone={<Sparkles className="size-5" aria-hidden />} titulo="Correção com IA (opcional)"
          texto={<>Usa o Claude, da Anthropic, com a sua própria chave de API. O uso é cobrado na sua conta da Anthropic. Sem chave, tudo funciona, só sem a sugestão automática.</>}>
          <p className="mb-3 text-[14px]">
            Situação: {temChave.data ? <strong className="text-sucesso-700">chave cadastrada</strong> : <strong>sem chave</strong>}
          </p>
          <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); salvarChave.mutate(chave) }}>
            <Campo rotulo={temChave.data ? 'Trocar a chave' : 'Chave de API da Anthropic'} dica="Começa com sk-ant-. Crie em console.anthropic.com → API Keys." className="min-w-64 flex-1">
              {(p) => <Entrada {...p} type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} placeholder="sk-ant-…" />}
            </Campo>
            <Botao type="submit" disabled={!chave.trim() || !noPrograma} carregando={salvarChave.isPending}><KeyRound className="size-4" aria-hidden />Salvar chave</Botao>
          </form>
          {temChave.data && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Botao variante="secundario" carregando={testar.isPending} onClick={() => testar.mutate()}>Testar chave</Botao>
              <Botao variante="fantasma" onClick={() => salvarChave.mutate('')}><Trash2 className="size-4" aria-hidden />Remover chave</Botao>
            </div>
          )}
          <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-cinza-600">
            <li>A chave fica guardada cifrada neste computador (não vai para a pasta de dados nem para as cópias de segurança).</li>
            <li>Quando você pede a correção com IA, vão para a Anthropic só a rubrica e o conteúdo daquele projeto: o PDF, ou o texto dos slides da apresentação. O vídeo nunca é enviado. O programa não manda o nome do estudante à parte, mas ele pode aparecer dentro do PDF ou dos slides.</li>
            <li>A IA só sugere: a nota vale depois que você confere e salva.</li>
          </ul>
        </Secao>

        <p className="text-[13px] text-cinza-600">Notamilho {versao.data ?? ''}</p>
      </div>

      <Dialogo aberto={confirmarRestaurar} aoMudar={setConfirmarRestaurar} titulo="Restaurar cópia de segurança?"
        descricao="Os dados atuais da pasta serão substituídos pelos da cópia. Antes disso, guardamos automaticamente uma cópia do estado atual dentro da pasta de dados."
        rodape={<>
          <Botao variante="secundario" onClick={() => setConfirmarRestaurar(false)}>Cancelar</Botao>
          <Botao variante="perigo" carregando={restaurar.isPending} onClick={() => restaurar.mutate()}>Escolher arquivo e restaurar</Botao>
        </>} />
    </>
  )
}
