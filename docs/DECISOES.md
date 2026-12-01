# Log de decisões

| Data | Decisão | Motivo | Aprovado por |
|---|---|---|---|
| 30/11/2026 | Usar o relatório de análise de 30/11/2026 como fonte única do escopo | Exigência da skill: não reconstruir de memória | — |
| 30/11/2026 | Stack provisória: React + TS + Vite + TanStack Router/Query + Tailwind + Radix | App interno com muita interação; próximo do original (React/TanStack/Tailwind) e fácil de ligar ao Supabase | pendente (Lucas) |
| 30/11/2026 | Direção visual provisória: A, Caderno de campo | Sóbria para uso prolongado, distinta do template shadcn verde | pendente (Lucas) |
| 30/11/2026 | Dados de exemplo em `content/` e camada `lib/api` tipada | Backend original não é acessível daqui; troca futura pelo Supabase | — (regra da skill) |
| 30/11/2026 | Paginação, ordenação, cartões no celular nas listas | Melhoria de UX de algo existente (tabelas estouravam, 157 linhas sem paginação) | — (melhoria) |
| 30/11/2026 | Rótulos legíveis para todos os status | Valores crus ("em_avaliacao") nos filtros | — (melhoria) |
| 30/11/2026 | Revisão em duas colunas com barra fixa de total e Salvar | Tela de 3.500 px com Salvar só no fim | — (melhoria) |
| 30/11/2026 | Total exibido = total salvo, com desempate explícito | Bug: tela mostrava 75 e salvava 84 | — (correção) |
| 30/11/2026 | Confirmação em todas as exclusões | Prevenção de erros (Nielsen) | — (melhoria) |
| 30/11/2026 | Rótulos ligados aos campos, nomes acessíveis em botões de ícone | WCAG 2.2 AA | — (melhoria) |
| 30/11/2026 | Nome "Banca Agrinho" e marca própria (espiga em trigo sobre verde) | Identidade própria em vez do template; confirmar com Lucas se mantém "Agrinho" | pendente (Lucas) |
| 30/11/2026 | Análise do .sb3 roda no navegador (fflate + project.json) | Paridade real da análise estática sem depender do servidor; pode migrar para o servidor | — |
| 30/11/2026 | Nota = pontos do nível; peso exibido e editável, mas não multiplica | O relatório não mostra o peso afetando a nota; hipótese a confirmar | pendente (Lucas) |
| 30/11/2026 | Aviso (sem bloquear) quando item obrigatório do nível não está marcado | Prevenção de erro sem mudar a regra; sugestão automática de nível fica para N3 | — (melhoria) |
| 30/11/2026 | Filtros das listas mantidos em memória durante a sessão, não na URL | Melhoria de UX; persistir na URL é a proposta N5 | — (melhoria) |
| 30/11/2026 | Aviso de "sair sem salvar" na revisão e no editor de rubrica | Prevenção de perda de trabalho | — (melhoria) |
| 30/11/2026 | Rotas /auth → /entrar e /rubricas/novo → /rubricas/nova com redirecionamento | Nomes em português correto; rota antiga continua funcionando | — |
| 30/11/2026 | robots Disallow e noindex; sem sitemap | App interno atrás de login | — |
| 30/11/2026 | Code splitting por rota | Performance: cada tela baixa só seu código | — |
| 30/11/2026 | Status de projeto e avaliação mantidos separados (com rótulos legíveis) e rubrica abre direto no editor | Mudanças estruturais E1 e E3 aguardam aprovação | — |
| 30/11/2026 | Nome do site: **Notamilho** (nota + milho), logo de espiga | Lucas pediu nome novo e divertido; notamilho.com.br e notamilho.com sem registro na consulta de 30/11/2026 (registro.br e RDAP da Verisign) | Lucas |
| 30/11/2026 | Stack React + TS + Vite + TanStack + Tailwind + Radix confirmada | "Faça o recomendado" | Lucas |
| 30/11/2026 | Direção visual A (Caderno de campo) confirmada | "Faça o recomendado" | Lucas |
| 30/11/2026 | E1: um só fluxo de status para projeto e avaliação | Aprovado | Lucas |
| 30/11/2026 | E2: uma avaliação por projeto; projetos com o mesmo nome só se forem de estudantes diferentes (bloqueado no cadastro, edição e CSV) | Aprovado com ajuste | Lucas |
| 30/11/2026 | E3 e E4: rubrica em leitura; confirmação de troca de perfil | Aprovado | Lucas |
| 30/11/2026 | N1 a N6 implementados | Aprovados | Lucas |
| 30/11/2026 | Sugestão de nível (N3) lê o número da regra textual ("no mínimo 2", "todos"); itens de todos os níveis aparecem juntos para marcar | Permite sugerir sem mudar o modelo da rubrica | — |
| 30/11/2026 | Rascunho (N4) fica no navegador por avaliação e some ao salvar | Não depende de backend | — |
| 30/11/2026 | Modo escuro (N6) redefine variáveis de cor; contraste AA verificado com axe nas telas principais | Acessibilidade | — |
| 01/12/2026 | Direção visual trocada para C (Colheita): azul-petróleo #0f4c5c, amarelo-sol #ffc93c, Plus Jakarta Sans, cantos 8/12/18 px | "vamos usar o C. Colheita" | Lucas |
| 01/12/2026 | Nota máxima de um projeto = 100 (critérios + desempate). Desempate segue de 0 a 10; os outros 90 pontos são divididos igualmente entre os critérios, em passos de meio ponto (resto vai para os primeiros). Scratch: 6 × 15 (níveis 3/9/12/15). Front-end: 4 × 22,5 (níveis 4,5/13,5/18/22,5). Salvar rubrica acima de 100 é bloqueado; editor ganhou "Distribuir igualmente" | Antes o máximo passava de 100 (Scratch 160, Front-end 110) | Lucas |
