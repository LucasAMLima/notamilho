# Novo mapa do site e rotas

Navegação principal (5 itens): Início, Projetos, Avaliações, Rubricas, Usuários (só admin).

| Rota antiga | Rota nova | Observação |
|---|---|---|
| /auth | /entrar | 301 |
| /trocar-senha | /trocar-senha | igual |
| / | / | Início |
| /projetos | /projetos | |
| /projetos/novo | /projetos/novo | |
| /projetos/$id | /projetos/$id | abas: visão geral, análise, avaliações |
| /projetos/$id/editar | /projetos/$id/editar | |
| /avaliacoes | /avaliacoes | |
| /avaliacoes/$id/revisar | /avaliacoes/$id/revisar | |
| /avaliacoes/$id/historico | /avaliacoes/$id/historico | |
| /rubricas | /rubricas | |
| /rubricas/novo | /rubricas/nova | 301 (gênero correto) |
| /rubricas/$id/editar | /rubricas/$id/editar | se E3 aprovada, /rubricas/$id passa a ser leitura |
| /usuarios | /usuarios | |

## Wireframes (resumo por template)
- **Lista** (projetos, avaliações, usuários): cabeçalho com h1 + ação primária; barra de busca e filtros; tabela paginada (cartões no celular); estados vazio, carregando (skeleton) e erro com "Tentar de novo".
- **Detalhe de projeto**: cabeçalho (nome, estudante, status, tipo, subcategoria, ações Nova avaliação / Editar / Excluir); abas.
- **Revisão**: trilha de critérios (com check de concluído) no topo; coluna esquerda com evidências (análise .sb3 ou link GitHub); coluna direita com critério atual (níveis em cartões, itens, zerar, justificativa); barra fixa inferior: total, Avaliar com IA, Salvar.
- **Formulário**: uma coluna, campos agrupados, erros inline, botão de envio com estado de carregamento.
- **Editor de rubrica**: lista de critérios à esquerda, painel do critério à direita.
