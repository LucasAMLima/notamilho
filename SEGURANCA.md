# Segurança do Notamilho

Auditoria de 01/12/2026, base OWASP Top 10 (2021/2025), ASVS nível 2, OWASP API Security Top 10 e CWE Top 25.

## 1. Resumo

O Notamilho hoje é um **front-end sem servidor**: login, permissões e dados vivem no `localStorage` do navegador, com dados fictícios. Não há chave de API, segredo ou backend no projeto.

**Antes:** nenhum segredo exposto e nenhuma dependência vulnerável, mas validação só na tela, exportação CSV aberta a injeção de fórmula, `.sb3` sem limite de descompactação, senha mínima de 6 caracteres sem limite de tentativas, nenhum cabeçalho de segurança e fontes carregadas do Google.

**Depois:** a camada de dados (`src/lib/api.ts`) valida tudo como um servidor faria, a CSP proíbe scripts inline e de terceiros, o `.sb3` é conferido pelo conteúdo e tem teto de tamanho, a exportação neutraliza fórmulas, senhas seguem regra de 8+ caracteres sem senhas comuns, há limite de tentativas de login, e o repositório ganhou varredura de segredos, auditoria de dependências e Dependabot no CI.

**O limite que nenhuma correção no navegador resolve:** enquanto não houver backend, qualquer pessoa com o DevTools aberto pode ler e alterar o `localStorage` (inclusive se passar por admin). Isso é aceitável para a demonstração com dados fictícios e **inaceitável com dados reais de estudantes**. A seção 5 lista o que o backend precisa ter.

## 2. Modelo de ameaças

| Ativo | Por que importa |
|---|---|
| Notas e pareceres | Definem o resultado do concurso; adulteração é o maior risco de negócio |
| Dados de estudantes (nome, NRE, ano, projeto) | Dados pessoais de **menores de idade** (LGPD art. 14) |
| Contas de admin/avaliador | Dão poder de editar notas, rubricas e usuários |
| Chave do modelo de IA (futura) | Custo financeiro se vazar |

Entradas não confiáveis: formulários, CSV de projetos, arquivo `.sb3` (zip enviado por terceiros), texto/arquivo de rubrica, links do GitHub, rascunhos guardados no navegador e, no futuro, respostas da IA.

Fronteiras: navegador → (futuro) Supabase Auth/PostgREST/Storage → Edge Functions → API do modelo de IA. Hoje só existe a primeira.

## 3. Achados

| ID | Gravidade | Categoria | Local | Descrição | Correção | Status |
|---|---|---|---|---|---|---|
| S-01 | Alta | A01 Broken Access Control, A07 Auth Failures | `src/lib/api.ts` | Sessão é só o id do usuário no `localStorage`; senhas em texto puro no `localStorage`; perfis checados no navegador. Qualquer um forja a sessão ou vira admin. | Inerente à demo sem backend. Ver seção 5. | **Requer backend** (risco aceito só para a demo com dados fictícios) |
| S-02 | Média | A03 Injection, CWE-1236 | `api.ts` `exportarCsv` | Nome de projeto/estudante começando com `=`, `+`, `-`, `@` virava fórmula ao abrir o CSV no Excel/Sheets (pode exfiltrar dados ou rodar comandos via DDE). | `celulaCsv()` prefixa `'` nessas células; números passam intactos. | Corrigido |
| S-03 | Média | CWE-409 (zip bomb), CWE-20 | `src/lib/sb3.ts` | `.sb3` descompactado sem limite e sem checar formato: um zip de 40 KB com `project.json` de 40 MB+ travava a aba; arquivo malformado gerava erro genérico. | Confere a assinatura `PK\x03\x04`, limita o `project.json` a 32 MB (declarado e real), valida a forma do JSON e limita nomes. | Corrigido |
| S-04 | Média | API3 Mass Assignment, CWE-915, CWE-20 | `api.ts` `salvarProjeto`, `importarCsvProjetos`, `salvarRevisao`, `criarUsuario`, `salvarRubrica`, `alterarPerfil` | Validação só na tela. `salvarProjeto` fazia `Object.assign` do objeto recebido; `salvarRevisao` aceitava nível/itens/nota fora da rubrica; importação confiava nas linhas pré-validadas pelo navegador. | Validação "de servidor" em cada função: campos escolhidos um a um, listas fechadas (tipo, status, subcategoria, perfil), tamanhos máximos, remoção de caracteres de controle, notas conferidas contra a rubrica, desempate 0–10, zerar só onde a rubrica permite, até 2.000 linhas por importação. | Corrigido (replicar no backend) |
| S-05 | Média | A07, ASVS 2.1 | `api.ts`, `TrocarSenha.tsx`, `Usuarios.tsx` | Senha mínima de 6 caracteres, sem bloqueio de senhas comuns. | Mínimo 8, máximo 128, lista de senhas comuns/óbvias, não pode conter o e-mail, nova senha diferente da atual. Mesma regra na tela e na camada de dados. | Corrigido |
| S-06 | Média | A07, CWE-307 | `api.ts` `entrar` | Tentativas de login ilimitadas. | 5 erros por e-mail = 1 minuto de espera, mensagem genérica mantida. **Na demo vale só na aba aberta**; o backend precisa do controle no servidor. | Corrigido na demo / requer backend |
| S-07 | Média | A05 Security Misconfiguration | `index.html`, hospedagem | Nenhum cabeçalho de segurança; script inline impedia uma CSP estrita. | Script de tema movido para `public/tema-inicial.js`; CSP e demais cabeçalhos em `cabecalhos-seguranca.ts`, aplicados no `vite preview` e gerados em `dist/_headers`. | Corrigido (falta aplicar no host, seção 6) |
| S-08 | Baixa | A08, LGPD | `index.html` | Fontes do Google Fonts: dependência de terceiro e IP de cada avaliador enviado ao Google. | Fontes servidas pelo próprio app (`@fontsource-variable/inter` e `literata`). CSP com `font-src 'self'`. | Corrigido |
| S-09 | Baixa | A01 | `api.ts` `exigirUsuario` | Quem estava com senha temporária era barrado só pelo roteador; a camada de dados atendia normalmente. | Camada de dados recusa tudo (exceto a troca de senha) até a senha ser trocada. | Corrigido |
| S-10 | Baixa | A04, LGPD | `Revisar.tsx`, `api.ts` `sair` | Rascunhos de revisão ficavam no navegador depois de sair (computador compartilhado na escola); rascunho era usado sem checar a forma. | `sair()` apaga os rascunhos; leitura confere a forma antes de usar. | Corrigido |
| S-11 | Baixa | A04 | `ProjetoDetalhe.tsx`, `Revisar.tsx`, `ProjetoForm.tsx` | Link do projeto ia para `href` sem nova checagem; validação por regex. (O React 19 já bloqueia `javascript:`, então o risco real era baixo.) | `linkGithubValido()` com `new URL`: só `https://github.com/usuario/repo`, sem porta, usuário/senha ou outro host. `hrefSeguro()` na hora de renderizar; link inválido aparece como texto. `rel="noopener noreferrer"`. | Corrigido |
| S-12 | Baixa | A01, robustez | `api.ts` | `proximaPendente` não checava sessão; `alterarPerfil`/`resetarSenha` quebravam com id inexistente. | Checagens adicionadas. | Corrigido |
| S-13 | Baixa | A08 Supply chain | repositório | Sem `.gitignore` para segredos, sem scanner, sem CI, sem Dependabot. | `.gitignore` com `.env*`, chaves e credenciais; `.env.example` com aviso sobre `VITE_`; workflow `seguranca.yml` (gitleaks no histórico inteiro, `npm audit --audit-level=high`, lint, build, checagem de source map/segredo no `dist`), actions fixadas por SHA, `permissions: contents: read`; Dependabot semanal (npm) e mensal (actions). | Corrigido |
| S-14 | Info | A07 | `Entrar.tsx`, `README.md` | Credenciais de demonstração na tela de login e no README. | Mantidas de propósito para a demo. **Remover antes de usar dados reais.** | Risco aceito (demo) |
| S-15 | Info | Segredos | código, histórico, `dist/` | Varredura de padrões de chaves (OpenAI, Anthropic, AWS, Google, GitHub, Stripe, Slack, SendGrid, JWT/Supabase, chaves privadas) no código, nos 2 commits do histórico e no build. | Nada encontrado. `npm audit`: 0 vulnerabilidades. | Ok |

Total: 1 alta, 6 médias, 6 baixas, 2 informativos. Corrigidos: 11 (2 deles precisam ser repetidos no backend). Dependem de backend ou de decisão do responsável: S-01, parte de S-04/S-06, S-14.

## 4. Configurações aplicadas

### Cabeçalhos (`cabecalhos-seguranca.ts`)
```
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; manifest-src 'self'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), interest-cohort=(), browsing-topics=()
X-Frame-Options: DENY
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
X-Robots-Tag: noindex, nofollow
```
`style-src 'unsafe-inline'` é necessário para os estilos dinâmicos do React, Radix e sonner; scripts inline continuam proibidos. Ao ligar o Supabase, acrescente a origem dele em `connect-src` (`https://<projeto>.supabase.co wss://<projeto>.supabase.co`).

### Regras de validação (`src/lib/seguranca.ts` + `src/lib/api.ts`)
- Link: `https://github.com/<usuario>/<repo>[/...]`, nada mais.
- Textos: sem caracteres de controle; nomes até 150, NRE até 80, link até 300, justificativa até 4.000, resumo até 8.000, observação até 2.000.
- Senha: 8 a 128 caracteres, fora da lista de comuns, sem o e-mail, diferente da atual.
- Login: 5 erros por e-mail → 60 s de espera.
- `.sb3`: extensão `.sb3`, até 100 MB, assinatura zip, `project.json` até 32 MB, até 1.000 alvos.
- CSV: até 2.000 linhas por importação; exportação com células neutralizadas.

## 5. Requisitos de segurança para o backend (Supabase)

Ao reimplementar `src/lib/api.ts`, **nada disso é opcional**:

1. **RLS ligado em todas as tabelas**, com políticas por perfil (`user_roles`): visualizador só lê; avaliador cria/edita projetos e avaliações; só admin mexe em rubricas, usuários e perfis. A tabela `user_roles` só pode ser alterada por admin (senão um avaliador se promove).
2. **Validação no servidor** das mesmas regras da seção 4 (constraints/`check` no banco, funções `security definer` ou Edge Functions). Em especial, a nota final é calculada no servidor a partir da rubrica, nunca aceita pronta do navegador.
3. **Chave da IA** (o original usa `openai/gpt-5-mini`) só como secret de Edge Function (`supabase secrets set`), nunca com prefixo `VITE_`. A função exige sessão de admin/avaliador, limita chamadas por usuário, limita tamanho da entrada, tem timeout e devolve só o necessário. Trate a resposta da IA como entrada não confiável (prompt injection pelo conteúdo do projeto do estudante): valide níveis e itens contra a rubrica, como `validarNotas` faz.
4. **`service_role` nunca no navegador.** Só a `anon` key vai para o front, e ela só é segura com o RLS do item 1.
5. **Auth**: senha mínima 8 e "leaked password protection" ligados no painel; rate limit de login do Supabase Auth ativo; troca de senha obrigatória no primeiro acesso validada no servidor; MFA (TOTP) para admins. `criarUsuario`/`resetarSenha` em Edge Function com checagem de admin.
6. **Storage**: bucket de `.sb3` privado, URLs assinadas curtas, limite de 100 MB e tipo no bucket, análise do `.sb3` no servidor com os mesmos limites de `sb3.ts`.
7. **Histórico de revisões** só com inserção (sem `update`/`delete` por política), para servir de trilha de auditoria das notas.
8. **Sessão**: o Supabase JS guarda o token no `localStorage` por padrão. Com a CSP estrita o risco de XSS é baixo, mas o ideal é sessão em cookie `HttpOnly` via `@supabase/ssr` se houver servidor.

## 6. Ações que só o responsável pode fazer (por urgência)

1. **Antes de qualquer dado real:** implementar a seção 5, remover as credenciais de demonstração (S-14) e publicar uma política de privacidade que cubra dados de menores (LGPD art. 14), com base legal definida com a coordenação do Agrinho.
2. **GitHub** (Settings → Code security): ligar *Secret scanning*, *Push protection*, *Dependabot alerts* e *Dependabot security updates*; proteger a branch `main` exigindo o workflow "Segurança e qualidade"; 2FA em todas as contas com acesso.
3. **Hospedagem**: quando escolher o host, aplicar os cabeçalhos. Netlify e Cloudflare Pages leem o `dist/_headers` gerado no build. Na Vercel, copie a lista para `vercel.json` → `headers`. Em nginx, `add_header ... always;`. Confirme HTTPS com redirecionamento e TLS 1.2+.
4. **Supabase/OpenAI**: alertas de faturamento e limite de gasto; MFA nas contas; chaves separadas para dev e produção.
5. **`security.txt`**: copiar `docs/security.txt.exemplo` para `public/.well-known/security.txt` com um e-mail de contato real e a data de expiração.
6. **HSTS preload** e registros DNS (CAA, SPF, DKIM, DMARC, DNSSEC) quando houver domínio próprio. Preload é difícil de desfazer: decidir com calma.

## 7. O que não pôde ser verificado

- Hospedagem, domínio, TLS e DNS: ainda não existem.
- Backend, RLS, Storage e a função de IA: ainda não existem (o app não chama o backend do site original).
- Configurações da conta do GitHub (secret scanning, proteção de branch, 2FA): sem acesso ao painel.
- O gitleaks não rodou localmente (instalação bloqueada no ambiente); a varredura local foi por padrões, e o gitleaks roda no CI a cada push/PR.

## 8. Como foi verificado

- Varredura de segredos por padrões no código, no histórico (`git log --all -p`) e no `dist/`.
- `npm audit`: 0 vulnerabilidades. `npm run typecheck`, `npm run lint`, `npm run build`: ok.
- Testes de jornada (`verificacao-jornadas.mjs`) com a CSP ativa no `vite preview`: todas as jornadas passam, axe sem violações em claro e escuro, nenhum erro de console (nenhuma violação de CSP).
- Testes negativos: links maliciosos (`javascript:`, `http:`, outro host, porta, usuário/senha) recusados; fórmulas neutralizadas no CSV; zip bomb de 41 KB → 40 MB recusado; arquivo que não é zip recusado; senhas fracas recusadas; bloqueio após 5 erros de login aparece na tela; nenhuma requisição a host externo.

## 9. Rotina de manutenção

- **Semanal (automático):** Dependabot e o workflow agendado de segunda.
- **Mensal:** revisar PRs do Dependabot; `npm audit`; revisar quem tem perfil admin.
- **A cada 6 meses ou ao trocar de equipe:** rotacionar a chave da IA e senhas de serviço; revisar acessos no GitHub, Supabase e hospedagem; testar restauração de backup.
- **A cada mudança grande** (backend, novo provedor, upload novo): reauditar com este documento.

## 10. Plano de resposta a incidentes

1. **Chave vazou:** revogar e gerar nova no painel do provedor (OpenAI: Settings → API keys; Supabase: Project Settings → API), atualizar o secret, redeploy, checar uso/faturamento. Apagar do histórico do git é opcional e não substitui a revogação.
2. **Conta comprometida:** resetar a senha, encerrar sessões no Supabase Auth, revisar `historico_revisoes` desde o último acesso legítimo e restaurar notas alteradas.
3. **Vazamento de dados de estudantes:** conter, registrar o que foi exposto e quando, avisar a coordenação do Agrinho e avaliar a comunicação à ANPD e aos responsáveis (LGPD art. 48).
4. Registrar cada incidente neste arquivo com data, causa e correção.
