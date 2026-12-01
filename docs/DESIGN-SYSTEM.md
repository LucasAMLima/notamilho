# Design system "Colheita" (Notamilho)

Sensação: escolar e acolhedor, com contraste firme. Azul-petróleo como base, amarelo-sol nos destaques e cantos bem arredondados. Escolhida pelo Lucas em 01/12/2026 (substitui a direção A, Caderno de campo).

## Tipografia
- **Plus Jakarta Sans** (400 a 800) em tudo: títulos em 800 com espaçamento -0,015em; números (notas, contadores) em 700 com `tabular-nums`.
- Corpo 15 px com entrelinha 1,6; inputs 16 px no celular (evita zoom no iOS).
- Escala: 12 · 13 · 14 · 15 · 21–22 · 28 · 34 px. `font-display: swap`.

## Cores (tokens em `src/styles/app.css`)
| Token | Hex | Uso |
|---|---|---|
| petroleo-700 | #0f4c5c | Primária: menu, botão primário, seleção |
| petroleo-600 | #175f6e | Item ativo do menu, hover |
| petroleo-50 / 100 | #e8f3f5 / #cfe6ea | Fundos de seleção |
| sol-400 | #ffc93c | Destaque: marca, barra do item ativo, foco no menu, "pular para o conteúdo" |
| sol-100 / 900 | #fff3cc / #3a2a00 | Selo de destaque, avisos de demo |
| papel | #fffdf6 | Fundo da página (off-white quente) |
| tinta | #10303a | Texto principal |
| cinza 50–950 | #faf8f1 → #14130f | Neutros quentes |
| sucesso / aviso / erro / info | 700 sobre 50 | Status |

Modo escuro: papel #0b181c, superfície #13252b, tinta #eaf2f3; textos em petroleo-700/800 viram #8fd3e0/#b9e4ec e foco #8fd3e0.

### Contraste verificado (WCAG AA = 4,5:1)
| Par | Razão | Resultado |
|---|---|---|
| tinta / papel | 13,7:1 | AA |
| cinza-600 / branco | 6,8:1 | AA |
| branco / petroleo-700 | 9,5:1 | AA |
| texto do menu #d7ebef / petroleo-700 | 7,7:1 | AA |
| branco / petroleo-600 | 7,2:1 | AA |
| tinta / sol-400 | 9,1:1 | AA |
| sol-900 / sol-100 | 12,5:1 | AA |
| sucesso-700 / sucesso-50 | 5,8:1 | AA |
| aviso-700 / aviso-50 | 5,7:1 | AA |
| erro-700 / erro-50 | 6,5:1 | AA |
| info-700 / info-50 | 5,9:1 | AA |
| branco / erro-600 | 5,4:1 | AA |
| escuro: tinta / papel | 15,9:1 | AA |
| escuro: #8fd3e0 / superfície | 9,5:1 | AA |

## Espaçamento, raios, sombras
Escala de 4 px (Tailwind). Raios 8 / 12 / 18 px. Sombras `card` (bem suave) e `pop` (diálogos). Conteúdo até 1240 px.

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
