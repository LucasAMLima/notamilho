# Notamilho

Notamilho é um programa para Windows de avaliação de projetos do Agrinho: cadastro de projetos (Scratch e GitHub), correção com rubricas, primeira leitura por IA (opcional, com chave própria), revisão humana, histórico e exportação no formato da planilha oficial. Tudo fica no computador de quem usa.

## Programa para Windows

O Notamilho é um programa que roda no computador, sem login e sem servidor. Na primeira abertura ele pede a pasta onde guardar os dados (sugestão: `Documentos\Notamilho`). Tudo fica nessa pasta:

```
<pasta escolhida>/
  notamilho-dados.json          projetos, avaliações, rubricas, histórico
  notamilho-dados.json.anterior versão anterior (salva a cada gravação)
  arquivos-sb3/<id>.sb3         cópia de cada .sb3 enviado
```

Em **Configurações**: seu nome (vai para o histórico), abrir ou trocar a pasta, salvar e restaurar cópia de segurança (.zip) e a chave da IA.

### Instalar
Baixe `Notamilho-Setup-<versão>.exe` (gerado pelo GitHub Actions em *Programa para Windows* → artefato) e execute. Como o instalador não é assinado digitalmente, o Windows pode mostrar "O Windows protegeu o computador": clique em **Mais informações → Executar assim mesmo**.

### Desenvolver

```bash
npm install
npm run dev          # interface no navegador (modo de teste, grava no localStorage)
npm run programa     # build + abre o programa (Electron)
npm run instalador   # build + gera release/Notamilho-Setup-<versão>.exe (no Windows)
npm run lint
npm run build && node testes/programa.mjs   # teste de ponta a ponta do programa (no Linux: xvfb-run -a)
```

### Correção com IA (opcional)
Usa o Claude (Anthropic, modelo `claude-opus-5-5`) com a chave de API do próprio usuário, cadastrada em Configurações. A chave fica cifrada no computador (Electron `safeStorage`) e só o processo principal a usa (`electron/ia.cjs`). Vai para a IA apenas a rubrica e o conteúdo do projeto: os blocos do .sb3 em texto, ou os arquivos de texto do repositório público no GitHub. A IA só sugere; a nota vale depois da revisão humana.

## Stack
React 19 + TypeScript + Vite, TanStack Router (rotas com code splitting) e TanStack Query, Tailwind CSS 4, Radix (dialog e tabs), lucide-react, sonner (toasts), fflate (leitura do .sb3).

## Onde mexer

| O quê | Onde |
|---|---|
| Processo principal: janela, pasta de dados, cópia de segurança, IA | `electron/main.cjs`, `electron/backup.cjs`, `electron/ia.cjs` |
| Ponte entre o app e o processo principal | `electron/preload.cjs`, `src/lib/armazenamento.ts` |
| Camada de dados e validações | `src/lib/api.ts` |
| Primeira abertura e Configurações | `src/pages/PrimeiraAbertura.tsx`, `src/pages/Configuracoes.tsx` |
| Tokens do design system | `src/styles/app.css` |
| Componentes base | `src/components/ui/` |
| Layout (menu lateral) | `src/components/layout/Shell.tsx` |
| Telas e rotas | `src/pages/`, `src/router.tsx` |
| Cálculo da nota | `src/lib/nota.ts` |
| Análise estática do .sb3 | `src/lib/sb3.ts` |
| Configuração do instalador | `package.json` → `build` |

## Segurança
No programa: janela com `contextIsolation`, `sandbox` e sem `nodeIntegration`; o app só enxerga as funções de `electron/preload.cjs`; CSP aplicada pelo protocolo `app://` (`electron/csp.cjs`), sem acesso à rede pela janela; links externos abrem no navegador; ids de arquivo validados contra travessia de pasta; gravação atômica. Veja também [`SEGURANCA.md`](SEGURANCA.md) (auditoria da versão site). O CI roda gitleaks, `npm audit`, lint e build (`seguranca.yml`) e testa e gera o instalador num Windows (`programa.yml`).

## Qualidade
- Acessibilidade WCAG 2.2 AA: rótulos ligados aos campos, foco visível, navegação por teclado, link "pular para o conteúdo", landmarks, um `h1` por página, contraste verificado, `prefers-reduced-motion`.
- Responsivo de 360 px a 1920 px (tabelas viram cartões abaixo de 768 px).

## Fluxo e regras

- **Status único** (projeto e avaliação): Pendente → Em avaliação → Aguardando revisão → Revisado, ou Rejeitado.
- **Uma avaliação por projeto.** Projetos podem repetir o nome (mesmo tema), mas não para o mesmo estudante.
- **Rubrica** abre em leitura (`/rubricas/:id`) e é editada em `/rubricas/:id/editar`.

## Recursos

- **Atalhos na revisão:** N/→ próximo critério, P/← anterior, 1–4 nível, S usa a sugestão, Ctrl/⌘+S salva, Ctrl/⌘+Enter salva e vai para a próxima, ? mostra a ajuda.
- **Salvar e próxima:** abre a próxima avaliação em andamento.
- **Sugestão de nível:** calculada a partir dos itens marcados e da regra de cada nível (`src/lib/nota.ts`).
- **Rascunho automático:** a revisão é guardada enquanto você edita e volta se o programa fechar.
- **Filtros na URL:** busca, filtros, página e ordenação das listas ficam no endereço.
- **Modo escuro:** claro, escuro ou do sistema, no menu lateral.

A pasta `docs/` traz as decisões, a matriz de paridade, as propostas, o diagnóstico, o mapa do site e o design system.
