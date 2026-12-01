# Diagnóstico de UX/UI do site original

Gravidade: alta, média, baixa. "Tipo" indica se a solução é melhoria (sem aprovação) ou depende de proposta (ver PROPOSTAS.md).

| # | Problema | Heurística / área | Gravidade | Solução proposta | Tipo |
|---|---|---|---|---|---|
| D1 | Tabelas estouram a largura; Status cortado; no celular somem "Novo projeto" e filtro | Mobile, design | Alta | Tabela com colunas prioritárias + cartões abaixo de 768 px; ações primárias no cabeçalho fixo | Melhoria |
| D2 | 157/147 linhas sem paginação nem ordenação | Desempenho, flexibilidade | Alta | Paginação (25 por página), ordenação por coluna, contagem "1–25 de 157" | Melhoria |
| D3 | Status duplicados e incoerentes (projeto x avaliação) | Visibilidade de estado | Alta | Fluxo único de status | E1 (aprovação) |
| D4 | Nota exibida (75) diferente da salva (84) | Consistência, prevenção de erro | Alta | Total único "critérios + desempate", calculado por uma só função | Correção |
| D5 | Valores técnicos crus ("em_avaliacao") | Linguagem do usuário | Média | Mapa de rótulos legíveis e cores por status | Melhoria |
| D6 | Várias avaliações por projeto sem indicar qual vale | Visibilidade de estado | Média | Destacar a mais recente; "oficial" depende de E2 | Melhoria + E2 |
| D7 | Detalhe Scratch com 7.500 px; avaliações no fim | Design minimalista, encontrabilidade | Média | Abas e seções recolhíveis por sprite | Melhoria |
| D8 | Revisão com 3.500 px, Salvar só no fim, sem navegação | Eficiência, visibilidade | Média | Duas colunas, trilha de critérios com estado, barra fixa com total e Salvar, aviso de saída sem salvar | Melhoria |
| D9 | "Abrir" rubrica entra direto em edição | Prevenção de erros | Média | Modo leitura | E3 (aprovação) |
| D10 | Troca de perfil sem confirmação | Prevenção de erros | Média | Diálogo de confirmação | E4 (aprovação) |
| D11 | Regra de nível só exibida, não aplicada | Prevenção de erros | Média | Aviso quando itens obrigatórios do nível escolhido não estão marcados (melhoria); sugestão automática é N3 | Melhoria + N3 |
| D12 | Spinner em tela branca a cada carga; perfil buscado 4x | Desempenho percebido | Média | Sessão em cache único (TanStack Query), skeletons no lugar de tela branca | Melhoria |
| D13 | Função de responsáveis leva 3,3 s | Desempenho | Média | Buscar junto com a lista; skeleton na coluna | Melhoria |
| D14 | Rótulos sem `for`; botões só de ícone sem nome | Acessibilidade (WCAG 1.3.1, 4.1.2) | Média | Componentes Field com label ligado; `aria-label` em ícones | Melhoria |
| D15 | Texto "Entre ou crie uma conta" sem cadastro | Correspondência com o mundo real | Baixa | Texto "Acesse com o e-mail cadastrado pela coordenação" | Melhoria |
| D16 | Erros de digitação e rótulo "CUSTOS" (costumes) | Consistência | Baixa | "Fantasias"; dados de exemplo revisados | Melhoria |
| D17 | Título "Front-and-scratch", descrição "reviewer", favicon padrão, selo Lovable | Identidade/SEO | Baixa | Título por página, favicon próprio, `noindex` (app interno) | Melhoria |
| D18 | Filtros se perdem ao recarregar | Flexibilidade | Média | N5 (filtros na URL) | N5 (aprovação) |

## Acessibilidade (WCAG 2.2 AA) — metas
Contraste AA em todos os pares, foco visível (anel de 2 px + offset), navegação completa por teclado, `h1` único por página, landmarks, link "Pular para o conteúdo", alvos ≥ 44 px no celular, `prefers-reduced-motion`.

## Performance — metas
JS por rota (code splitting), sem bibliotecas pesadas, fontes com `font-display: swap` e subset latin, sem telemetria de terceiros.

## SEO
App interno atrás de login: `robots.txt` com `Disallow: /` e `noindex`; títulos por página só para abas do navegador e histórico. Sitemap não se aplica (registrado como decisão).
