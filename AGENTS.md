# AGENTS.md — LiveDesign

Regras para quem muda o código deste projeto, gente ou agente. Direto ao ponto: o que fazer, o que não pode quebrar e por quê.

**LiveDesign** é uma extensão Chrome (Manifest V3) com painel flutuante estilo Figma/Framer rodando direto sobre qualquer site no ar. O designer itera visualmente em CSS variables (design tokens), tipografia, espaçamento, dimensões e copy no DOM real e exporta um patch estruturado ("Publish") para sua LLM/IDE aplicar no código e abrir PR.

Stack: **Manifest V3**, **Vite + React 19 + TypeScript**, **Shadow DOM** (isolamento total de CSS), **lucide-react** para ícones, sem backend.

## Comandos

```bash
npm run dev          # build em watch mode para testar no Chrome
npm run build        # build de produção em dist/
npm test             # suite E2E em Chrome headless (inclui React 19 real)
npx tsc --noEmit     # checagem de tipos
```

Para testar no Chrome: `chrome://extensions` → ativar **Modo do desenvolvedor** → **Carregar sem compactação** → selecionar a pasta `dist/`.

## Fluxo de trabalho

- **Idioma:** conversa com o usuário, este arquivo e comentários de código em `pt-BR`. Textos da UI em inglês curto e direto estilo Figma/Framer (sem frases prolixas). Mensagens de commit em inglês.
- **Antes de escrever código:** ler o que a mudança toca e parar no primeiro degrau que resolve:
  1. Não criar opção, abstração ou configuração "para depois".
  2. Reusar os tokens (`src/styles/tokens.css`) e primitivas (`src/ui/primitives/`).
  3. Usar APIs da plataforma antes de adicionar dependência nova.
  4. Escrever o mínimo que funciona bem.
- **Comentários:** explicar o *porquê*, em pt-BR, sem narrar o óbvio.
- **Sem prolixidade na UI:** rótulos de 1–2 palavras (`Size`, `Weight`, `Line`, `Track`, `Padding`, `Width`, `Copy`). Nada de subtítulos explicativos ou tutoriais ocupando espaço no painel.

## Interface e Design System (Default Dark — inspirado no Figma)

Baseado diretamente nas definições de interface do projeto irmão **Mock Studio**:

- **Tokens sempre.** Cor, espaço, raio e tipografia vêm exclusivamente de `src/styles/tokens.css` (injetados no `:host` do Shadow DOM). Nada de hex ou pixel solto em componente.
- **Hierarquia do escuro (regra do Figma):** o fundo é o mais escuro e o que fica por cima dele é mais claro. Nada que repousa sobre uma superfície pode ser mais escuro que ela:
  - `--black-000` (`#121212`): base mais escura
  - `--sidebar-bg` / `--black-100` (`#1c1c1e`): painel flutuante e pílula minimizada
  - `--surface-subtle` / `--black-200` / `--black-300` (`#262629`): inputs, trilhos de segmented control, cards internos
  - `--surface-hover` / `--black-400` (`#303034`): hover de controles
  - `--surface-active` / `--black-500` (`#3e3e44`): item selecionado / ativo
- **Superfícies flutuantes sólidas:** o painel flutuante e a pílula minimizada usam `--sidebar-bg` sólido, **sem transparência / glassmorphism** — o site atrás não pode vazar e prejudicar a leitura.
- **Campos do painel:** `NumberField`, `Select`, `ColorField` e `SegmentedTabs` compartilham a altura `--field-height` (`32px`) e raio `--radius-sm` (`6px`), em painel de `--panel-width` (`296px`).
- **Padding e Margin estilo Figma UI3 (`SpacingControl`):** por padrão, 1 linha com Horizontal (`L+R`), Vertical (`T+B`, mostrando `Mixed` quando diferem) e botão de toggle para expandir os 4 lados individuais em grade 2×2. `Gap` só aparece em containers `flex`/`grid`.
- **Toggle vs Segmented vs CTA (nunca confundir):**
  - **Liga/desliga binário** → `Switch` (trilho `--switch-track-off`, ativo discreto).
  - **Escolha exclusiva (abas / alinhamento)** → `SegmentedTabs` (trilho `--segmented-track`, item ativo com fundo `--surface-active`, **nunca** com o visual branco de CTA).
  - **CTA principal único** (ex.: `Publish` / `Copy Patch`) → botão de alto contraste (`--button-active-bg` `#f4f4f6` com texto `--button-active-fg` `#121212`), reservado exclusivamente à ação primária.
  - **Ação secundária** → `--button-bg` com borda `--button-border`.
  - **Ação destrutiva** → `--danger-fg` (`#ff8080`, WCAG AA ≥ 4.5:1 sobre `--button-bg` e `--surface-hover`).
- **Selecionado** é marcado por fundo e cor, **nunca por negrito** (evita layout shift).
- **Gatilhos discretos** (`✕`, minimizar, reset individual) não têm fundo pesado no repouso; usam `IconButton` quiet.
- **Contraste e legibilidade WCAG AA:** piso de fonte de `11px` em rótulos secundários/badges e `12px` em corpo, abas, botões e inputs (nunca `< 11px`); texto secundário e placeholders (`--sidebar-muted` `#a6a6b0`) sempre ≥ 4.5:1 sobre a superfície onde aparecem; `:focus-visible` explícito em todos os controles interativos.
- **Seleção de texto:** `user-select: none` em todo o painel para não pintar rótulos ao arrastar o painel ou scrub de números; `user-select: text` explicitamente em `input`, `textarea` e preview de patch.
- **Ícones:** `lucide-react` (única exceção: os 3 micro-SVGs geométricos de 14×14 do `SpacingControl` em `DesignTab.tsx` que reproduzem os glifos Horizontal/Vertical/Lados Individuais do Figma UI3).

## Arquitetura da Extensão (Manifest V3)

- **Painel flutuante em Shadow DOM:** injetado em um container `<div id="livedesign-root">` com `attachShadow({ mode: 'open' })`. Isso garante:
  1. Zero impacto na largura real da viewport do site (fundamental para revisão responsiva).
  2. Isolamento total de CSS (o site não quebra a extensão e a extensão não vaza estilos pro site).
  3. Minimização rápida para uma pílula discreta no canto (ou via atalho `Alt + D` / clique no ícone da extensão).
- **Ignorar o próprio DOM:** o inspector (hover, seleção, medição e Change Ledger) deve **sempre** ignorar nós dentro de `#livedesign-root` e `#livedesign-overlay`.
- **Change Ledger (fonte única da verdade):** toda alteração (CSS inline em elemento, copy editado inline ou `:root` CSS variable alterada) passa pelo `ChangeLedger`:
  - Guarda valor original (`before`) e novo (`after`) para permitir Undo individual e Reset All sem recarregar a página.
  - Captura metadados úteis para a LLM encontrar o código-fonte: seletor CSS estável, tag, `id`, `data-testid`, classes (incluindo classes Tailwind), trecho de texto e hierarquia de ancestrais.
- **Regras obrigatórias de Manifest V3:**
  - `manifest_version: 3`, `background.service_worker` (sem estado em variáveis globais; usar `chrome.storage` quando persistir).
  - Sempre `async`/`await` em APIs `chrome.*`, nunca `.then()`.
  - `"action": {}` no `manifest.json` para `chrome.action.onClicked` funcionar (sem `default_popup`).
  - Se `manifest.json` referenciar ícones, os arquivos PNG reais nas dimensões exatas precisam existir em `dist/icons/`.
  - Sem scripts inline em HTML nem `eval()`.
  - Em `onMessage` com resposta assíncrona, retornar `true`.
