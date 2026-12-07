# Ideathon

Ideathon é um programa para Windows de avaliação de projetos do Agrinho: cadastro de projetos com PDF, apresentação (PPT) e vídeo, correção de cada parte com a sua rubrica, distribuição configurável dos 100 pontos, primeira leitura por IA (opcional, com chave própria; vídeo pelo Gemini), revisão humana, histórico, exportação no formato da planilha oficial e relatório em PDF (Avaliações → **Gerar relatórios**: nome do projeto, pontuação e resumo de cada avaliação do filtro atual). Tudo fica no computador de quem usa.

## Programa para Windows

O Ideathon é um programa que roda no computador, sem login e sem servidor. Na primeira abertura ele pede a pasta onde guardar os dados (sugestão: `Documentos\Ideathon`). Tudo fica nessa pasta:

```
<pasta escolhida>/
  ideathon-dados.json           projetos, avaliações, rubricas, histórico
  ideathon-dados.json.anterior versão anterior (salva a cada gravação)
  anexos/<id do projeto>/pdf.pdf          cópia do PDF (trabalho escrito)
  anexos/<id do projeto>/ppt.pptx         cópia da apresentação (.pptx, .pdf ou .odp)
```

O vídeo **não é copiado**: o projeto guarda só o caminho do arquivo no computador ou um link (YouTube, Drive). Por isso o vídeo também não entra na cópia de segurança.

Quem já usava a versão anterior do programa (com outro nome) não precisa fazer nada: ao instalar o Ideathon, a pasta de dados, a chave da IA e as cópias de segurança antigas continuam valendo.

Em **Configurações**: seu nome (vai para o histórico), a rubrica de cada parte, os pontos de PDF + vídeo e PPT + vídeo, abrir ou trocar a pasta, salvar e restaurar cópia de segurança (.zip) e a chave da IA.

### Instalar
Baixe `Ideathon-Setup-<versão>.exe` (gerado pelo GitHub Actions em *Programa para Windows* → artefato) e execute. Como o instalador não é assinado digitalmente, o Windows pode mostrar "O Windows protegeu o computador": clique em **Mais informações → Executar assim mesmo**.

### Desenvolver

```bash
npm install
npm run dev          # interface no navegador (modo de teste, grava no localStorage)
npm run programa     # build + abre o programa (Electron)
npm run instalador   # build + gera release/Ideathon-Setup-<versão>.exe (no Windows)
npm run lint
npm run build && node testes/programa.mjs   # teste de ponta a ponta do programa (no Linux: xvfb-run -a)
npm run build && node testes/relatorio-pdf.mjs   # botão Gerar relatórios (PDF)
```

### Correção com IA (opcional)
Dois jeitos, escolhidos em Configurações:

- **Plano Claude (Claude Code)**, o padrão: usa o plano Pro ou Max da pessoa, sem custo extra (gasta o limite de uso do plano). O Ideathon roda o Claude Code instalado no computador (`claude -p`, `electron/claudeCode.cjs`) numa pasta temporária com só a rubrica e a parte do projeto, só com a ferramenta de leitura (Read) liberada, sem MCP, plugins nem configurações do usuário, e recebe a nota em JSON validado pelo esquema (`--json-schema`). O andamento aparece num painel tipo console na tela de correção, com botão para cancelar. Instalação no Windows: `irm https://claude.ai/install.ps1 | iex` no PowerShell e depois `claude auth login`.
- **Chave de API**: usa a API da Anthropic (modelo `claude-opus-5-5`) com a chave do usuário, cifrada no computador (Electron `safeStorage`), cobrada por uso.

O Claude corrige o PDF e a apresentação, uma parte de cada vez, com a rubrica daquela parte: o PDF vai como documento; a apresentação .pptx/.odp vai como texto dos slides e das anotações. A IA só sugere; a nota vale depois da revisão humana.

### Vídeo com IA (Gemini, protótipo)
O vídeo é corrigido pelo **Gemini** (Google), que assiste ao vídeo inteiro, imagem e fala juntas (`electron/gemini.cjs`). Em Configurações → **Vídeo: Gemini (Google)**: cole a chave de API do Gemini (crie em aistudio.google.com → Get API key). Ela fica cifrada com `safeStorage` no perfil do Windows (nunca na pasta de dados nem no repositório) e nunca volta para a janela: a tela mostra só que existe uma chave e quando foi cadastrada, e dá para trocar ou remover, nunca ver ou copiar e, se quiser, troque o modelo (padrão `gemini-3.8-flash`).

- **Vídeo no computador** (.mp4, .mov, .webm, .avi, .wmv, até 2 GB): é enviado à Files API do Gemini com nome genérico, analisado e apagado de lá ao terminar. `.mkv` não é aceito pelo Gemini.
- **Link do YouTube** (público ou não listado): o Gemini assiste pelo link. Links do Google Drive e de outros sites não funcionam: baixe o vídeo e escolha o arquivo.
- Na tela de **Revisar**, no critério do vídeo, **Avaliar Vídeo com IA** mostra o andamento num painel e aplica o nível sugerido de cada critério, com a justificativa e os **momentos do vídeo (MM:SS)** usados como evidência. O professor confere (abrindo o vídeo nesses momentos), ajusta e salva: só então vira nota. O histórico registra o modelo usado.
- Testes: `node testes/gemini.mjs` (serviço) e `npm run build && xvfb-run -a node testes/video-ia.mjs` (programa), os dois contra um Gemini falso local (`testes/gemini-falso.mjs`).

### Ranking e desempate com IA (Claude)
Em **Ranking** ficam os projetos revisados, da maior para a menor nota (com filtro por ano escolar). Projetos com a mesma nota final aparecem num grupo de empate, com dois botões:

- **Desempatar com IA**: o Claude (plano Claude ou chave de API, como na correção) compara só os empatados, guiado pela rubrica, a partir dos **relatórios de correção já feitos** de cada um (nível e justificativa de cada critério do PDF/PPT e do vídeo, e o resumo). Nenhum arquivo, apresentação ou vídeo é enviado de novo. Ele devolve a ordem e uma justificativa curta para cada projeto.
- **Ordenar sem IA**: o professor ordena e escreve a justificativa.

O professor muda a ordem com as setas, ajusta os textos e clica em **Aplicar desempate**. A nota final muda para não haver mais empate: o primeiro mantém a nota e cada seguinte fica 0,1 ponto abaixo do anterior (0,01 se não couber antes da próxima nota do ranking). Cada projeto do grupo ganha, no fim do **Resumo da avaliação**, o parágrafo **Critério desempate** (também numa coluna do CSV), e o histórico registra o desempate. Se a nota da rubrica mudar depois, ou a avaliação deixar de estar como Revisado, o desempate é desfeito, o parágrafo sai do resumo e o projeto volta a aparecer empatado. Teste: `npm run build && xvfb-run -a node testes/desempate.mjs`.

## Stack
React 19 + TypeScript + Vite, TanStack Router (rotas com code splitting) e TanStack Query, Tailwind CSS 4, Radix (dialog e tabs), lucide-react, sonner (toasts), fflate (cópia de segurança em .zip e leitura do texto do .pptx).

## Onde mexer

| O quê | Onde |
|---|---|
| Processo principal: janela, pasta de dados, anexos, cópia de segurança, IA | `electron/main.cjs`, `electron/anexos.cjs`, `electron/backup.cjs`, `electron/ia.cjs`, `electron/claudeCode.cjs`, `electron/gemini.cjs` |
| Ponte entre o app e o processo principal | `electron/preload.cjs`, `src/lib/armazenamento.ts` |
| Camada de dados e validações | `src/lib/api.ts` |
| Primeira abertura e Configurações | `src/pages/PrimeiraAbertura.tsx`, `src/pages/Configuracoes.tsx` |
| Tokens do design system | `src/styles/app.css` |
| Componentes base | `src/components/ui/` |
| Layout (menu lateral) | `src/components/layout/Shell.tsx` |
| Telas e rotas | `src/pages/`, `src/router.tsx` |
| Cálculo da nota | `src/lib/nota.ts` |
| Combinações de arquivos e nota final por parte | `src/lib/distribuicao.ts`, `src/components/projeto/SecaoPontos.tsx` |
| Configuração do instalador | `package.json` → `build` |

## Segurança
No programa: janela com `contextIsolation`, `sandbox` e sem `nodeIntegration`; o app só enxerga as funções de `electron/preload.cjs`; CSP aplicada pelo protocolo `app://` (`electron/csp.cjs`), sem acesso à rede pela janela; links externos abrem no navegador; ids de arquivo validados contra travessia de pasta; gravação atômica. Veja também [`SEGURANCA.md`](SEGURANCA.md) (auditoria da versão site). O CI roda gitleaks, `npm audit`, lint e build (`seguranca.yml`) e testa e gera o instalador num Windows (`programa.yml`).

## Qualidade
- Acessibilidade WCAG 2.2 AA: rótulos ligados aos campos, foco visível, navegação por teclado, link "pular para o conteúdo", landmarks, um `h1` por página, contraste verificado, `prefers-reduced-motion`.
- Responsivo de 360 px a 1920 px (tabelas viram cartões abaixo de 768 px).

## Fluxo e regras

- **Status único** (projeto e avaliação): Pendente → Em avaliação → Aguardando revisão → Revisado, ou Rejeitado.
- **Uma avaliação por projeto.** Projetos podem repetir o nome (mesmo tema), mas não para o mesmo estudante.
- **Cinco combinações de arquivos.** PDF + vídeo (50 + 50) e PPT + vídeo (50 + 50) valem nota; os pontos são editáveis em Configurações e cada combinação soma 100. Só PDF, só PPT ou só vídeo: o projeto é rejeitado ao criar a avaliação (e volta para correção se os arquivos forem completados). PDF e PPT juntos não são aceitos no cadastro. PDF e PPT podem ser corrigidos pelo professor ou pela IA (Claude); o vídeo, pelo professor ou pela IA (Gemini). Em todos, a nota vale depois da revisão do professor.
- **Pontos de uma parte** = (nota na rubrica da parte ÷ máximo da rubrica) × pontos da parte no cenário. Se os arquivos do projeto mudam, a nota já salva é recalculada no novo cenário.
- **Adicionar pasta de projetos** (em Projetos, ao lado de Novo projeto): escolha uma pasta com uma subpasta por projeto. Cada subpasta vira um projeto com o nome dela (só o nome, sem estudante). Dentro: PDF + vídeo ou PPT (.pptx/.odp) + vídeo. Com um arquivo só (só PDF, só PPT ou só vídeo), o projeto é cadastrado e rejeitado automaticamente. Ficam de fora, com o motivo na prévia: pasta com PDF e PPT juntos, mais de um arquivo do mesmo tipo, .ppt antigo, nenhum arquivo aceito ou nome já cadastrado. Teste: `xvfb-run -a node testes/pasta-projetos.mjs`.
- **Rubrica** abre em leitura (`/rubricas/:id`) e é editada em `/rubricas/:id/editar`.

## Recursos

- **Atalhos na revisão:** N/→ próximo critério (passa pelas três partes), P/← anterior, 1–4 nível, S usa a sugestão, Ctrl/⌘+S salva, Ctrl/⌘+Enter salva e vai para a próxima, ? mostra a ajuda.
- **Salvar e próxima:** abre a próxima avaliação em andamento.
- **Sugestão de nível:** calculada a partir dos itens marcados e da regra de cada nível (`src/lib/nota.ts`).
- **Rascunho automático:** a revisão é guardada enquanto você edita e volta se o programa fechar.
- **Filtros na URL:** busca, filtros, página e ordenação das listas ficam no endereço.
- **Modo escuro:** claro, escuro ou do sistema, no menu lateral.

A pasta `docs/` traz as decisões, a matriz de paridade, as propostas, o diagnóstico, o mapa do site e o design system.
