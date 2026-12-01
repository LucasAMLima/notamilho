# Design system "Caderno de campo" (Notamilho)

Sensação: editorial e sóbrio, com cara de documento oficial de banca. Feito para quem corrige projetos por horas.

## Tipografia
- **Literata** (serifa, 500/600): títulos e números (notas, contadores), com `font-variant-numeric: tabular-nums`.
- **Inter** (400/500/600): texto, rótulos, controles. Corpo 15 px; inputs 16 px no celular (evita zoom no iOS).
- Escala: 12 · 13 · 14 · 15 · 21–22 · 28 · 34 px. `font-display: swap`.

## Cores (tokens em `src/styles/app.css`)
| Token | Hex | Uso |
|---|---|---|
| mata-700 | #1e4d3a | Primária: menu, botão primário, seleção |
| mata-600 | #2c6a50 | Item ativo do menu, foco |
| mata-50 | #eef3ea | Fundos de seleção |
| trigo-400 | #e8b931 | Destaque (marca, "pular para o conteúdo") |
| trigo-100 / 900 | #fbf1cf / #2b2100 | Selo de destaque, avisos de demo |
| papel | #fbfbf7 | Fundo da página |
| tinta | #17201b | Texto principal |
| cinza 50–950 | #f6f7f4 → #111613 | Neutros |
| sucesso / aviso / erro / info | 700 sobre 50 | Status |

### Contraste verificado (WCAG AA = 4,5:1)
| Par | Razão | Resultado |
|---|---|---|
| tinta / papel | 16,1:1 | AA |
| cinza-600 / branco | 5,7:1 | AA |
| branco / mata-700 | 9,6:1 | AA |
| mata-100 / mata-700 | 7,5:1 | AA |
| branco / mata-600 | 6,4:1 | AA |
| trigo-900 / trigo-100 | 14,1:1 | AA |
| sucesso-700 / sucesso-50 | 5,8:1 | AA |
| aviso-700 / aviso-50 | 5,4:1 | AA |
| erro-700 / erro-50 | 6,5:1 | AA |
| info-700 / info-50 | 6,0:1 | AA |
| branco / erro-600 | 5,4:1 | AA |

## Espaçamento, raios, sombras
Escala de 4 px (Tailwind). Raios 6 / 10 / 14 px. Sombras `card` (sutil) e `pop` (diálogos). Conteúdo até 1240 px.

## Movimento
120 ms (hover) e 200 ms (base), curva `cubic-bezier(.2,.8,.2,1)`. Tudo desligado com `prefers-reduced-motion`.

## Breakpoints
sm 640 · md 768 (tabela ↔ cartões) · lg 1024 (menu lateral fixo, revisão em duas colunas) · xl 1280.

## Componentes (`src/components/ui`)
| Componente | Estados cobertos |
|---|---|
| Botao (primário, secundário, fantasma, perigo; sm/md) | hover, foco, ativo, desabilitado, carregando |
| Campo + Entrada / Selecao / AreaTexto / Caixa | rótulo ligado, dica, erro (aria-invalid + aria-describedby), obrigatório, desabilitado |
| Selo (neutro, info, aviso, sucesso, erro, destaque) | com ou sem ponto |
| Cartao, CartaoTitulo | — |
| Dialogo, Confirmar | foco preso, Esc, carregando na confirmação |
| Abas (Radix) | teclado com setas |
| Paginacao | primeira/última página desabilitadas, contagem anunciada |
| CabecalhoOrdenavel | aria-sort |
| Cabecalho + trilha (breadcrumbs) | aria-current |
| Esqueleto, Vazio, Erro | carregando, vazio, erro com "Tentar de novo" |
| Toasts (sonner) | sucesso, erro |
| Menu lateral / menu móvel | ativo, foco, Esc fecha |

## Modo escuro (N6)
A classe `.dark` no `<html>` redefine superfícies (`superficie` #1a211d, `papel` #111613), texto (`tinta` #e9ede7), a escala de cinza invertida e os fundos de estado. Textos de cor ganham tons claros (links #8fcfa3, sucesso #7fd39c, aviso #f0c36a, erro #f19a91, info #9cc2f5). O menu lateral mantém o verde. A preferência fica no navegador (claro, escuro ou sistema) e é aplicada antes da primeira pintura.
