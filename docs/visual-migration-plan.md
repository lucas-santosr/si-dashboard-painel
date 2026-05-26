# Plano de Migração Visual — SI Dashboard ENERGIMP

**Data:** 2026-05-25  
**Escopo:** Frontend (`static/index.html` → design system ENERGIMP)  
**Backend:** sem alterações (FastAPI + `/api/sis` permanecem iguais)

---

## 1. Objetivo

Migrar o dashboard de SI do visual atual (tema escuro customizado, fontes Oswald/Rajdhani/Share Tech Mono) para o **ENERGIMP Design System**, preservando:

- Toda a lógica JavaScript existente (filtros, sort, countdown, API)
- A identidade de **sala de controle / mission control**
- Alta densidade informacional com hierarquia clara

> **Princípio guia (DS §05):** cores só como sinal (status/alerta); UI neutra/escura; vermelho apenas para erro/crítico.

---

## 2. Diagnóstico — Estado atual vs Design System

### 2.1 Paleta de cores

| Token DS | Hex oficial | Variável atual | Hex atual | Ação |
|----------|-------------|----------------|-----------|------|
| `PRIMARY` | `#3E5285` | `--accent` | `#314CB6` | Substituir |
| `SECONDARY` | `#749DD2` | `--accent2` | `#74ADD5` | Substituir (≈ similar) |
| `SUCESSO` | `#00C08E` | `--green` | `#00D28D` | Substituir |
| `AVISO` | `#F5A623` | `--amber` | `#F5A623` | ✅ Igual |
| `ERRO` | `#D0021B` | `--red` | `#E84040` | Substituir |
| `BG BASE` | `#0B0E14` | `--bg` | `#07090f` | Substituir |
| `BG SURFACE` | `#161B26` | `--bg2` | `#0d1120` | Substituir |
| `BG ELEVATED` | `#1E2533` | `--bg3` | `#141929` | Substituir |
| `BORDER` | `#2A3241` | `--border` | `#1e2a45` | Substituir |
| `PANEL` | `#F9F9F5` | `--panel` | `#0a0e1a` (escuro!) | **Mudança estrutural** |
| `TEXT PRIMARY` | `#D1D5DB` | `--text` | `#c9d4e8` | Substituir |
| `TEXT MUTED` | `#9CA3AF` | `--text-dim` | `#5a6a88` | Substituir |

**Gap crítico:** hoje `--panel` é escuro; no DS, `PANEL` é **off-white** usado no **header** e **thead da tabela** para alto contraste sobre fundo escuro.

### 2.2 Tipografia

| Papel | Design System | Atual | Ação |
|-------|---------------|-------|------|
| UI / headings | **Inter** | Oswald + Rajdhani | Migrar |
| Dados / mono | **Roboto Mono** | Share Tech Mono | Migrar |

```html
<!-- Substituir import atual -->
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;700&display=swap" rel="stylesheet">
```

### 2.3 Tokens de layout (DS §03)

| Token | Valor DS | Atual (aprox.) | Ação |
|-------|----------|----------------|------|
| `--radius-sm` | `4px` | `2–3px` | Padronizar |
| `--radius-md` | `8px` | — | Adotar |
| `--radius-lg` | `12px` | — | Adotar |
| `--card-padding` | `24px` | `13–18px` | Ajustar KPIs |
| `--spacing-panel` | `16px` | `11–28px` | Padronizar |
| `--shadow-card` | `none` | — | Manter flat |
| `--gradient-bg` | scanline sutil | `body::before` scanline | Refinar conforme DS |

### 2.4 Componentes — conformidade

| Componente | Regra DS | Estado atual | Prioridade |
|------------|----------|--------------|------------|
| **Header** | Fundo `PANEL` claro, logo badge `PRIMARY` | Fundo escuro `--panel` | 🔴 Alta |
| **KPI Card** | `BG SURFACE` + borda 1px | Grid com gap 1px | 🟡 Média |
| **Status Badge** | `BG ELEVATED`, texto semântico, uppercase | OK estruturalmente, cores desalinhadas | 🟡 Média |
| **Tabela thead** | Fundo `PANEL` claro, separador `BORDER` | Fundo escuro `--bg3` | 🔴 Alta |
| **Tabela tbody** | `Roboto Mono` nos dados | Share Tech Mono (similar) | 🟢 Baixa |
| **Filter Button** | Borda `SECONDARY`; ativo = `PRIMARY` | Accent custom | 🟡 Média |
| **Progress Bar** | Track `BG ELEVATED`, fill `PRIMARY` | Track border, fill variável por status | 🟡 Média |
| **Complexo strip** | Similar a nav/sidebar (`BG BASE`, ativo `PRIMARY`) | Custom | 🟡 Média |
| **Overlay loading** | Não especificado | Spinner custom | 🟢 Baixa |

---

## 3. Estratégia técnica

### Abordagem recomendada: **CSS tokens + refatoração gradual**

Manter **Vanilla JS** (sem rewrite de framework) e extrair assets:

```
static/
├── index.html          # shell HTML (sem CSS/JS inline)
├── css/
│   ├── tokens.css      # :root — todos os tokens DS
│   ├── base.css        # reset, body, gradient-bg, scrollbar
│   ├── components.css  # header, kpi, table, badges, toolbar...
│   └── utilities.css   # helpers (hidden, sr-only)
├── js/
│   └── dashboard.js    # lógica existente (sem alteração funcional)
└── assets/             # favicon, logo (opcional — hoje base64 inline)
```

**Por quê não migrar para React agora?**
- Escopo visual, não funcional
- API já estável
- Entrega incremental com menor risco

**Tailwind (fase opcional 2):** se o DS crescer, mapear tokens em `tailwind.config.js`:

```js
theme: {
  extend: {
    colors: {
      primary: '#3E5285',
      secondary: '#749DD2',
      surface: { base: '#0B0E14', DEFAULT: '#161B26', elevated: '#1E2533' },
      // ...
    },
    fontFamily: {
      sans: ['Inter', 'sans-serif'],
      mono: ['Roboto Mono', 'monospace'],
    },
  },
}
```

---

## 4. Tokens CSS — referência de implementação

Criar `static/css/tokens.css`:

```css
:root {
  /* Brand */
  --color-primary:   #3E5285;
  --color-secondary: #749DD2;

  /* Semantic */
  --color-success: #00C08E;
  --color-warning: #F5A623;
  --color-error:   #D0021B;

  /* Backgrounds */
  --color-bg-base:     #0B0E14;
  --color-bg-surface:  #161B26;
  --color-bg-elevated: #1E2533;
  --color-border:      #2A3241;
  --color-panel:       #F9F9F5;

  /* Text */
  --color-text:      #D1D5DB;
  --color-text-muted:#9CA3AF;
  --color-text-on-panel: #1E2533;  /* texto escuro sobre PANEL claro */

  /* Typography */
  --font-ui:   'Inter', system-ui, sans-serif;
  --font-data: 'Roboto Mono', ui-monospace, monospace;

  /* Layout */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --card-padding: 24px;
  --spacing-panel: 16px;
  --shadow-card: none;

  /* Atmosphere */
  --gradient-bg: repeating-linear-gradient(
    to bottom,
    transparent 0px, transparent 2px,
    rgba(0, 0, 0, 0.04) 2px, rgba(0, 0, 0, 0.04) 4px
  );
}
```

### Mapa de aliases (compatibilidade durante migração)

Durante a transição, manter aliases temporários no `:root`:

```css
--accent:  var(--color-primary);
--accent2: var(--color-secondary);
--bg:      var(--color-bg-base);
--bg2:     var(--color-bg-surface);
--bg3:     var(--color-bg-elevated);
--text:    var(--color-text);
--text-dim: var(--color-text-muted);
```

Remover aliases na **Fase 4** (limpeza).

---

## 5. Plano por fases

### Fase 0 — Preparação (0,5 dia)

- [ ] Criar branch `feat/design-system-migration`
- [ ] Extrair CSS e JS do `index.html` para arquivos separados
- [ ] Adicionar `tokens.css` com variáveis DS
- [ ] Validar que dashboard funciona idêntico (zero mudança visual ainda)
- [ ] Screenshot “before” para comparação

**Critério de aceite:** comportamento 100% igual; apenas estrutura de arquivos muda.

---

### Fase 1 — Fundação visual (1 dia)

**Escopo:** tokens, tipografia, fundo, header.

| Tarefa | Detalhe |
|--------|---------|
| Aplicar tokens de cor | Substituir `:root` atual por tokens DS |
| Trocar fontes | Inter (UI) + Roboto Mono (dados) |
| Refinar `gradient-bg` | Scanline sutil conforme DS §03 |
| **Header claro** | `background: var(--color-panel)` |
| Texto no header | `--color-text-on-panel` para títulos |
| Logo badge COG | `background: var(--color-primary); color: #fff` |
| Relógio / live dot | Manter semântica; ajustar cores |

**Mockup mental do header:**

```
┌────────────────────────────────────────────────────────────── PANEL (#F9F9F5)
│ [LOGO]  COG  VISÃO GERAL · SI          ATUALIZADO  ↺  ● AO VIVO  17:04:33
└──────────────────────────────────────────────────────────────
```

**Critério de aceite:** header claro legível; resto do dashboard ainda escuro; sem regressão funcional.

---

### Fase 2 — Componentes de dados (1–2 dias)

**Escopo:** KPIs, complexo strip, toolbar, tabela.

#### KPI Strip
- Fundo: `BG SURFACE` por card
- Borda: `1px solid var(--color-border)` (sem grid gap colorido)
- Label: `TEXT MUTED`, uppercase, `Roboto Mono`, 9–10px
- Valor: `Inter` 600, 24–28px
- Cores semânticas: success/warning/error/primary (nunca decorativo)

#### Complexo Strip
- Fundo cards: `BG ELEVATED`
- Ativo: borda inferior `PRIMARY` (3px)
- Hover: `rgba(62, 82, 133, 0.08)` (primary @ 8%)
- Barra de proporção: track `BORDER`, fill `SECONDARY`

#### Toolbar / Filtros
- Fundo: `BG SURFACE`
- Filter btn default: borda `SECONDARY`, texto `TEXT MUTED`
- Filter btn active: fundo `PRIMARY`, texto branco
- Search: `BG ELEVATED`, borda `BORDER`, focus `SECONDARY`

#### Tabela
- **thead:** fundo `PANEL`, texto `--color-text-on-panel`, borda inferior `PRIMARY` 2px
- **tbody:** fundo transparente, fonte `Roboto Mono` para Nº SI, datas, equipamento
- **hover row:** `rgba(62, 82, 133, 0.06)`
- **row-alert:** pulse sutil com `--color-error` @ 7% (não exagerar)
- Sticky header ao scroll

**Critério de aceite:** tabela legível com header claro; KPIs alinhados ao DS; filtros com estados claro/ativo.

---

### Fase 3 — Badges, progresso e estados (1 dia)

| Elemento | Especificação DS |
|----------|------------------|
| Status badge | `BG ELEVATED` + borda semântica + dot pulsante só em "Em Tempo Real" |
| Fase pill | Neutro: elevated + border, sem cor forte |
| Complexidade | Warning (média) / Primary tint (baixa) |
| Doc indicator | Success (sim) / neutro escuro (não) |
| Progress bar | Track: elevated; fill: primary (prog < 80), warning (80–99), error (100+) |
| Empty state | Mono, muted, sem ícone genérico |
| Overlay loading | Spinner com borda `BORDER`, top `SECONDARY` |
| Error box | Error @ 10% bg, borda error |

**Critério de aceite:** cores aparecem **somente** onde há significado operacional.

---

### Fase 4 — Polish UX (1 dia)

- [ ] Transições: `150ms ease` em hover/focus (não mais)
- [ ] Focus visible nos botões e inputs (acessibilidade)
- [ ] Reduzir animação `rowIn` — manter sutil ou só no first load
- [ ] Footer: `BG SURFACE`, texto muted
- [ ] Scrollbar customizada com tokens DS
- [ ] Remover aliases CSS legados
- [ ] Remover base64 inline do logo → `static/assets/logo-energimp.png`
- [ ] Favicon
- [ ] Screenshot “after” + checklist visual

**Critério de aceite:** dashboard indistinguível de mockup DS em espírito; WCAG AA nos pares panel/text.

---

## 6. Matriz componente → classes CSS (target)

| Componente | Classes propostas | Tokens principais |
|------------|-----------------|-------------------|
| `.header` | `.header` | panel, border, text-on-panel |
| `.kpi` | `.kpi`, `.kpi__label`, `.kpi__value` | bg-surface, border, text-muted |
| `.complexo-card` | `.complexo-card`, `.complexo-card--active` | bg-elevated, primary |
| `.filter-btn` | `.filter-btn`, `.filter-btn--active` | secondary, primary |
| `.data-table` | `.data-table`, `.data-table__head`, `.data-table__row` | panel, border, font-data |
| `.status-badge` | `.status-badge--exec`, `--preop`, `--anal` | success, warning, secondary |
| `.progress-bar` | `.progress-bar`, `.progress-bar__fill` | bg-elevated, primary |

---

## 7. JavaScript — o que NÃO muda

Preservar integralmente:

- `loadData()`, `fetch('/api/sis')`
- `buildKPI()`, `buildComplexos()`, `buildTable()`, `buildRow()`
- Filtros, sort, search, countdown
- Mapeamento de colunas API → campos internos

**Única alteração JS prevista:** classes CSS geradas em `buildRow()` se renomeadas na Fase 2 (buscar/substituir).

---

## 8. Regras de UX (DS §05 — checklist de revisão)

Antes de considerar concluído, validar:

- [ ] Parece **sala de controle**, não relatório executivo genérico
- [ ] Alta densidade — espaço negativo é funcional, não decorativo
- [ ] Vermelho só em alerta/prazo vencido/erro
- [ ] Tipografia transmite telemetria/sistemas embarcados
- [ ] Fundo escuro com profundidade (gradient sutil, não flat puro)
- [ ] Header claro cria âncora visual forte
- [ ] Nenhuma sombra pesada (`shadow-card: none`)
- [ ] Status legível em 2 segundos de scan visual

---

## 9. Cronograma sugerido

| Fase | Duração | Entregável |
|------|---------|------------|
| 0 — Preparação | 0,5 dia | Arquivos separados + tokens base |
| 1 — Fundação | 1 dia | Header claro + tipografia + cores base |
| 2 — Componentes | 1–2 dias | KPI, tabela, filtros, complexos |
| 3 — Badges/estados | 1 dia | Semântica de cores completa |
| 4 — Polish | 1 dia | Acessibilidade, assets, limpeza |
| **Total** | **4,5–5,5 dias** | Dashboard conforme DS |

---

## 10. Riscos e mitigações

| Risco | Mitigação |
|-------|-----------|
| Header claro quebra contraste do logo | Testar logo ENERGIMP sobre PANEL; ajustar padding |
| Google Fonts bloqueado na rede corp. | Self-host Inter + Roboto Mono em `static/fonts/` |
| Regressão funcional ao extrair JS | Fase 0 sem mudança visual; testes manuais checklist |
| Complexo pills coloridos demais | Reduzir saturação; usar apenas abreviação + border subtle |
| Hot reload abre browser repetidamente | Já resolvido com debounce em `main.py` |

---

## 11. Checklist de validação final

```markdown
[ ] python main.py → browser abre em localhost:8000
[ ] 41 SIs carregam corretamente
[ ] Header com fundo claro (#F9F9F5)
[ ] thead da tabela com fundo claro
[ ] KPIs com borda 1px, sem grid gap colorido
[ ] Filtros: default secondary, active primary
[ ] Progress bar: track elevated, fill primary
[ ] Prazo vencido: vermelho DS (#D0021B)
[ ] Fontes: Inter (UI) + Roboto Mono (dados)
[ ] Nenhuma cor decorativa fora de status
[ ] /api/health ok
[ ] Responsivo em 1280px e 1920px
```

---

## 12. Próximo passo imediato

Iniciar **Fase 0** no modo Agent:

1. Extrair CSS/JS de `index.html`
2. Criar `static/css/tokens.css` com tokens oficiais
3. Validar paridade funcional
4. Commit: `chore: extract frontend assets for design system migration`

Depois, **Fase 1** com header claro — maior impacto visual com menor risco à lógica.

---

## Referência

Design System ENERGIMP (documento oficial, 2026) — seções:
1. Paleta de Cores
2. Tipografia
3. Tokens CSS Completos
4. Componentes: Diretrizes e Regras
5. Personalidade Visual e Atmosfera
