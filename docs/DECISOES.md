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
| 02/12/2026 | Notamilho deixa de ser site e vira programa instalável que roda só no computador, sem login e sem banco remoto | Projetos dos alunos ficam só na máquina do usuário | Lucas |
| 02/12/2026 | Empacotamento com Electron | Reaproveita todo o app React; grava arquivos de verdade; instalador .exe | Lucas |
| 02/12/2026 | Só Windows (instalador NSIS x64, Windows 10 e 11) | Sistema do Lucas e das escolas; outros sistemas podem vir depois | Lucas |
| 02/12/2026 | Dados numa pasta escolhida pelo usuário na primeira abertura (sugestão: Documentos\Notamilho): `notamilho-dados.json` + `arquivos-sb3/`. Trocar de pasta abre os dados se a pasta já tiver, senão copia os atuais. Cópia de segurança .zip (exportar/restaurar, com cópia automática antes de restaurar) | Permite pendrive ou pasta sincronizada | Lucas |
| 02/12/2026 | IA com chave própria: Claude (Anthropic), chave cifrada no computador (safeStorage), chamada pelo processo principal. Vai para a IA só a rubrica e o conteúdo do projeto (blocos do .sb3 em texto ou arquivos do repositório público), sem nome do estudante. Importação de rubrica com IA aceita PDF ou texto | Antes a IA era só simulada | Lucas |
| 02/12/2026 | Um usuário por computador, sem perfis nem tela de Usuários; histórico mantido com o nome digitado em Configurações | Login e perfis só existiam por causa do servidor | Lucas |
| 02/12/2026 | Programa abre vazio, sem projetos nem rubricas; dados de exemplo removidos | Começar limpo | Lucas |
| 02/12/2026 | Projeto passa a ter três arquivos: PDF, apresentação (PPT) e vídeo. Eles substituem Scratch e GitHub (o .sb3, o link do GitHub, a subcategoria e a análise do .sb3 saem do programa) | Pedido do Lucas | Lucas |
| 02/12/2026 | Uma rubrica por parte (PDF, PPT, vídeo), escolhida em Configurações; pontos da parte = (nota na rubrica ÷ máximo da rubrica) × pontos da parte | Cada material é avaliado com seus próprios critérios | Lucas |
| 02/12/2026 | Pesos separados: PDF 30, PPT 30, vídeo 40 por padrão, editáveis (somam 100). PDF e PPT: professor ou IA; vídeo: só professor | Pedido do Lucas (60 para PDF+PPT, 40 para o vídeo) | Lucas |
| 02/12/2026 | Arquivo faltando: por padrão os pontos são redistribuídos entre os presentes, na proporção dos pesos; os 7 cenários aparecem numa tabela em Configurações e cada um pode ser personalizado (soma até 100) | Orientar professor e IA em todos os casos possíveis | Lucas |
| 02/12/2026 | Vídeo não é copiado: guarda o caminho do arquivo no computador ou um link https. Só abre arquivos com extensão de vídeo. Fica fora da cópia de segurança | Vídeos são grandes demais para copiar | Lucas |
| 02/12/2026 | PDF e apresentação são copiados para `anexos/<projeto>/` na pasta de dados e entram na cópia de segurança. Apresentação aceita .pptx, .pdf ou .odp; .ppt antigo é recusado com orientação para salvar como .pptx ou PDF | A IA precisa ler o arquivo; .ppt binário não é legível sem o PowerPoint | — |
| 02/12/2026 | A IA lê o PDF como documento e a apresentação .pptx/.odp como texto dos slides e anotações; avalia uma parte por vez, com a rubrica dela | Menor custo e respeito à rubrica de cada parte | — |
| 02/12/2026 | Importação por CSV continua para a lista de projetos (nome, estudante, NRE, ano); arquivos são anexados depois em cada projeto. Avaliações antigas (Scratch/GitHub) mantêm a nota antiga até serem corrigidas de novo, já por parte; projetos antigos ficam, sem anexos | Compatibilidade com dados da versão anterior | — |
| 02/12/2026 | Se os arquivos de um projeto mudam depois de avaliado, a nota salva é recalculada no novo cenário | Evitar nota que não bate com os arquivos presentes | — |
| 02/12/2026 | "Avaliar com IA" pode usar o plano Claude (Pro/Max) pelo Claude Code instalado no computador, além da chave de API; o plano é o padrão. Não automatizar o site claude.ai com navegador headless | Sem custo extra para o Lucas; o acesso automatizado ao claude.ai é proibido pelos termos e quebraria com mudanças no site | Lucas |
| 02/12/2026 | O Claude Code roda isolado: pasta temporária só com a rubrica e a parte do projeto, só a ferramenta Read, sem MCP, plugins, hooks nem configurações do usuário, saída validada por esquema; andamento num painel tipo console, com cancelar e limite de 15 minutos | Segurança e previsibilidade da correção | — |
| 02/12/2026 | Concordância nos avisos ("rubrica da Apresentação") e anos 10 a 12 mostrados como 1ª a 3ª série | Correções pedidas na conversa | — |
| 03/12/2026 | Só cinco combinações de arquivos: PDF + vídeo (50 + 50) e PPT + vídeo (50 + 50) valem nota, com pontos editáveis em Configurações (cada uma soma 100); só PDF, só PPT ou só vídeo: projeto rejeitado. Substitui os pesos 30/30/40 e os 7 cenários | Pedido do Lucas | Lucas |
| 03/12/2026 | PDF e PPT juntos não são aceitos: o cadastro e a edição pedem só um dos dois. Projeto antigo com os dois não pode ser corrigido até remover um | "Não permitir PDF e PPT juntos" | Lucas |
| 03/12/2026 | Projeto com um arquivo só é rejeitado na hora de criar a avaliação (sem nota, com o motivo no resumo e no histórico). Se depois os arquivos forem completados, a avaliação volta para correção; se um projeto avaliado ficar com um arquivo só, é rejeitado | Regra das cinco combinações aplicada pelo programa, sem depender do professor | — |
| 03/12/2026 | Programa renomeado para **Ideathon**, com ícone de foguete subindo (janela, barra de tarefas, instalador, atalhos, favicon e cabeçalho). Quem já usava a versão anterior continua com a mesma pasta de dados, chave da IA e cópias de segurança; o instalador atualiza por cima da versão anterior | Pedido do Lucas | Lucas |
| 05/12/2026 | Importação de lista de projetos por CSV removida (botão, diálogo e funções). Projetos são cadastrados pelo formulário. A exportação de avaliações em CSV continua | "Não precisamos dessa funcionalidade" | Lucas |
