# Notamilho

Notamilho é o redesign do painel interno de avaliação de projetos do Agrinho: cadastro de projetos (Scratch e GitHub), correção com rubricas, primeira leitura por IA, revisão humana, histórico e exportação no formato da planilha oficial.

## Rodar

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + build de produção em dist/
npm run preview    # serve o build
npm run lint
```

Versão de demonstração para hospedagem estática sem reescrita de rotas (usa `#/rota`):

```bash
VITE_HASH=1 npx vite build --base ./
```

### Acessos de exemplo
| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | coordenacao@exemplo.org | agrinho123 |
| Avaliador | marta@exemplo.org | agrinho123 |
| Visualizador | fernanda@exemplo.org | agrinho123 |
| Primeiro acesso (troca obrigatória) | nova@exemplo.org | temporaria1 |

Os dados ficam no `localStorage` do navegador. Para voltar ao estado inicial, apague a chave `notamilho:db:v2`.

## Stack
React 19 + TypeScript + Vite, TanStack Router (rotas com code splitting) e TanStack Query, Tailwind CSS 4, Radix (dialog e tabs), lucide-react, sonner (toasts), fflate (leitura do .sb3).

## Onde mexer

| O quê | Onde |
|---|---|
| Tokens do design system (cores, fontes, raios, sombras) | `src/styles/app.css` |
| Componentes base (botão, campos, selo, cartão, diálogo, abas, paginação, estados) | `src/components/ui/` |
| Layout (menu lateral, menu móvel, link "pular para o conteúdo") | `src/components/layout/Shell.tsx` |
| Telas | `src/pages/` |
| Rotas e guardas por perfil | `src/router.tsx` |
| Rótulos legíveis de status, subcategorias, perfis | `src/lib/rotulos.ts` |
| Cálculo da nota (único para tela e salvamento) | `src/lib/nota.ts` |
| Análise estática do .sb3 | `src/lib/sb3.ts` |
| **Camada de dados (trocar pelo backend real)** | `src/lib/api.ts` |
| Rubricas de exemplo | `src/content/rubricas.ts` |
| Dados de exemplo (157 projetos fictícios) | `src/content/seed.ts` |

## Ligar ao backend real
Toda leitura e gravação passa por `src/lib/api.ts`. Reimplemente cada função com as mesmas assinaturas usando o Supabase (tabelas `profiles`, `user_roles`, `projetos`, `avaliacoes`, `notas_criterio`, `rubricas`, `criterios`, `criterio_niveis`, `criterio_nivel_itens`, `historico_revisoes` e o bucket de `.sb3`). Os pontos marcados com `TODO(backend)` são:

- `avaliarComIA`: hoje é um stub local; trocar pela função de servidor com o modelo de IA.
- `importarRubricaComIA`: stub que lê uma linha por critério; trocar pela função de servidor.
- `salvarProjeto` / `reanalisarSb3`: enviar o arquivo ao storage. A análise do `.sb3` já é real e roda no navegador (`src/lib/sb3.ts`); pode ser movida para o servidor.
- `importarCsvProjetos`, `criarUsuario`, `resetarSenha`: funções de servidor.

Nenhuma chamada aponta para o backend do site original.

## Segurança
Veja [`SEGURANCA.md`](SEGURANCA.md): achados da auditoria, cabeçalhos/CSP (`cabecalhos-seguranca.ts`, gerados em `dist/_headers`), regras de validação (`src/lib/seguranca.ts`) e **o que o backend precisa ter antes de receber dados reais**. Senhas novas: mínimo de 8 caracteres, sem senhas comuns. O CI (`.github/workflows/seguranca.yml`) roda gitleaks, `npm audit`, lint e build.

## Qualidade
- Acessibilidade WCAG 2.2 AA: rótulos ligados aos campos, foco visível, navegação por teclado, link "pular para o conteúdo", landmarks, um `h1` por página, contraste verificado, `prefers-reduced-motion`.
- Responsivo de 360 px a 1920 px (tabelas viram cartões abaixo de 768 px).
- App interno: `robots.txt` com `Disallow: /` e `noindex`.

## Fluxo e regras

- **Status único** (projeto e avaliação): Pendente → Em avaliação → Aguardando revisão → Revisado, ou Rejeitado.
- **Uma avaliação por projeto.** Projetos podem repetir o nome (mesmo tema), mas não para o mesmo estudante.
- **Rubrica** abre em leitura (`/rubricas/:id`); só admin edita (`/rubricas/:id/editar`).
- **Troca de perfil** de usuário pede confirmação.

## Recursos

- **Atalhos na revisão:** N/→ próximo critério, P/← anterior, 1–4 nível, S usa a sugestão, Ctrl/⌘+S salva, Ctrl/⌘+Enter salva e vai para a próxima, ? mostra a ajuda.
- **Salvar e próxima:** abre a próxima avaliação em andamento.
- **Sugestão de nível:** calculada a partir dos itens marcados e da regra de cada nível (`src/lib/nota.ts`).
- **Rascunho automático:** a revisão é guardada no navegador enquanto você edita e volta se a página fechar.
- **Filtros na URL:** busca, filtros, página e ordenação das listas ficam no endereço.
- **Modo escuro:** claro, escuro ou do sistema, no menu lateral.

## Testes de jornada

`verificacao-jornadas.mjs` percorre as jornadas com Playwright e roda o axe em modo claro e escuro (precisa de `playwright-core`, `@axe-core/playwright` e um Chrome; o app servido em `localhost:4173` via `npm run preview`).

A pasta `docs/` traz as decisões, a matriz de paridade, as propostas, o diagnóstico, o mapa do site e o design system.
