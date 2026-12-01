# Matriz de paridade — Banca Agrinho (redesign)

Contrato do projeto: ao final, toda linha precisa estar **feito** ou **removido com aprovação**.
Fonte: relatório de análise (30/11/2026), https://claude.ai/artifact/Y7WbNAJM2dtHKVHfSt8Mhe

| # | Funcionalidade original | Onde aparece | Como funcionava | Equivalente no novo site | Status |
|---|---|---|---|---|---|
| 1 | Login por e-mail e senha | /auth | Supabase Auth | Tela de login com validação inline, mensagem de erro clara, texto sem "crie uma conta" | feito |
| 2 | Troca de senha obrigatória no 1º acesso | /trocar-senha | Supabase Auth, mín. 6 caracteres e confirmação | Mesma regra, com indicador de requisitos e guarda de rota | feito |
| 3 | Sair | Menu lateral | Supabase signOut | Menu do usuário no rodapé da navegação | feito |
| 4 | Perfis admin, avaliador e visualizador | Todo o app | user_roles + RLS | Mesmos 3 perfis; ações escondidas/desabilitadas conforme perfil | feito |
| 5 | Dashboard com 4 contadores | / | HEAD count por status | Contadores clicáveis que abrem a lista já filtrada | feito |
| 6 | Atalhos do dashboard (3) | / | Links | Ações rápidas (Novo projeto, Avaliações pendentes, Rubricas) | feito |
| 7 | Lista de projetos com busca | /projetos | Carrega tudo, filtra no cliente | Tabela com paginação, ordenação por coluna, cartões no celular | feito |
| 8 | Filtro por status do projeto | /projetos | Select com valores crus | Select com rótulos legíveis | feito |
| 9 | Filtro por subcategoria (Sub 1, Sub 2, Front-end) | /projetos, /avaliacoes | Select | Select com rótulos legíveis | feito |
| 10 | Responsáveis (quem submeteu, quem avaliou) | Listas | Server function lenta (3,3 s) | Coluna carregada junto com a lista (camada api) | feito |
| 11 | Novo projeto GitHub (link) | /projetos/novo | Form → tabela projetos | Formulário com tipo em abas, validação de URL GitHub inline | feito |
| 12 | Novo projeto Scratch (upload .sb3 ≤ 100 MB) | /projetos/novo | Storage + análise | Zona de soltar arquivo, progresso de upload, validação de extensão e tamanho | feito |
| 13 | Subcategoria calculada pelo ano escolar | /projetos/novo | 6º/7º = Sub 1; 8º/9º = Sub 2 | Mesma regra, exibida como texto derivado | feito |
| 14 | Status inicial e rubrica no cadastro | /projetos/novo | Selects | Selects legíveis; rubrica sugerida pelo tipo | feito |
| 15 | Importar projetos GitHub por CSV (; ou ,) | /projetos/novo | Server function | Diálogo de importação com pré-visualização das linhas antes de confirmar | feito (stub de servidor) |
| 16 | Editar projeto | /projetos/:id/editar | Reusa formulário | Mesmo formulário em modo edição | feito |
| 17 | Excluir projeto | Detalhe/lista | DELETE | Ação com diálogo de confirmação | feito |
| 18 | Detalhe do projeto: dados, link ou arquivo | /projetos/:id | Página única longa | Cabeçalho resumido + abas (Visão geral, Análise Scratch, Avaliações) | feito |
| 19 | Análise estática do .sb3 (sprites, scripts, blocos, variáveis, listas, fantasias, sons, blocos próprios, eventos, simulação) | /projetos/:id | Server function | Resumo em números + seções recolhíveis por sprite; rótulo "fantasias" corrigido | feito |
| 20 | Reanalisar .sb3 | /projetos/:id | Server function | Botão com estado de carregando | feito |
| 21 | Lista de avaliações do projeto | /projetos/:id | Fim da página | Aba própria, com indicação da avaliação mais recente | feito (agora uma única avaliação por projeto, E2) |
| 22 | Nova avaliação | /projetos/:id | Cria avaliação pendente | Botão primário no cabeçalho do projeto | feito (só quando o projeto ainda não tem avaliação, E2) |
| 23 | Lista de avaliações com filtros (status, subcategoria, rubrica) | /avaliacoes | Carrega tudo | Tabela paginada, ordenável, filtros legíveis | feito |
| 24 | Exportar CSV no formato da planilha oficial | /avaliacoes | Download no cliente | Mesmo formato; exporta o recorte filtrado | feito |
| 25 | Revisar avaliação: nível por critério, itens, justificativa | /avaliacoes/:id/revisar | Página longa (3.500 px) | Duas colunas: evidências à esquerda, critério atual à direita, navegação entre critérios | feito |
| 26 | Zerar critério com condição oficial | Revisar | Checkbox | Checkbox com a condição visível e efeito imediato na nota | feito |
| 27 | Critério de desempate com nota livre | Revisar | Número fora da soma | Campo separado, total exibido como "critérios + desempate" | feito |
| 28 | Nota final calculada | Revisar | Tela mostrava 75, salvo 84 | Barra fixa com total = valor salvo (bug corrigido) | feito |
| 29 | Avaliar com IA | Revisar | Server function (gpt-5-mini) | Botão com progresso e preenchimento visível por critério (stub na camada api) | feito (stub da IA na camada api) |
| 30 | Resumo da avaliação, status, "revisado humanamente", observação | Revisar | Campos no fim | Painel de conclusão na barra fixa / último passo | feito |
| 31 | Salvar revisão (atualiza status do projeto e histórico) | Revisar | Botão no fim | Botão sempre visível na barra fixa, com aviso de alterações não salvas | feito |
| 32 | Histórico da avaliação (ação, autor, data, modelo de IA, nota) | /avaliacoes/:id/historico | Linha do tempo | Linha do tempo com filtros por tipo (IA/humano) | feito |
| 33 | Lista de rubricas | /rubricas | Cartões | Cartões com nº de critérios, versão, ativa | feito |
| 34 | Nova rubrica: importar com IA (arquivo ≤ 2 MB ou texto) ou vazia | /rubricas/novo | Server function | Assistente em 2 passos com revisão do que a IA extraiu | feito (stub da IA na camada api) |
| 35 | Editor de rubrica (critérios, pesos, ordem, foco, desempate, zerar, níveis, itens obrigatórios, regra) | /rubricas/:id/editar | Formulário longo | Editor em árvore (lista de critérios + painel do critério) com validação | feito (com modo leitura separado, E3) |
| 36 | Excluir rubrica, critério, nível, item | Editor | DELETE | Com confirmação; botões de ícone com nome acessível | feito |
| 37 | Usuários: lista, troca de perfil, reset de senha | /usuarios | Tabela | Tabela responsiva; reset com confirmação | feito (troca de perfil com confirmação, E4) |
| 38 | Criar usuário com senha temporária (≥ 6) e perfil | /usuarios | Server function | Diálogo com validação inline | feito |
| 39 | Toasts de feedback | Todo o app | sonner | Toasts acessíveis (role=status) | feito |
| 40 | Página 404 | Qualquer rota | Link ao início | 404 com atalhos úteis | feito |
