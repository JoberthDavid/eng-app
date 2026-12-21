# Diagnóstico de UX/UI e plano de execução — eng-app

**Data:** 19/12/2026
**Situação:** fases 1 a 5 executadas. O resultado está na seção 8, que
separa o que foi implementado (A) do que ficou pendente ou depende de
backend (B).
**Referência:** `docs/DESIGN_SYSTEM.md` continua sendo o padrão. Este
documento aponta onde o código diverge dele e propõe como corrigir.

---

## 1. Escopo e método

- **Código:** os 47 componentes (`src/app/**/*.component.*`), as rotas
  (`app.routes.ts`), o shell (`app.component`, `layout/sidebar`) e a camada
  global de estilos (`src/styles/`, 2.001 linhas).
- **Telas:** 16 telas capturadas com dados reais do ambiente local
  (orçamento 1, modo "soma dos planos"), em desktop (1440×900) e celular
  (390×844). As capturas ficam fora do repositório e servem de "antes" para
  a comparação da Fase 5.
- **Contagem por padrão:** script sobre os templates (seção 4).

## 2. O que já está bom (preservar e reaproveitar)

- **Tokens de cor, espaço, raio e tipografia.** Nenhum componente usa cor
  hexadecimal fixa. Os temas claro, escuro e do sistema funcionam.
- **Camada comum em uso.** `.page-header`, `.section-header`, `.table-card`,
  `.primary-action` / `.secondary-action` / `.table-action`, `.alert--*` e
  `.state-message` aparecem na maioria das telas.
- **Acessibilidade de base.** `role="alert"` e `role="status"` em 29 telas,
  `:focus-visible` definido (14 regras), botões com `type` e diálogo próprio
  no lugar de `confirm()`.
- **Números.** `font-variant-numeric: tabular-nums` nas classes `.numeric`
  e `.number`, e formatadores centralizados (`core/format`).
- **Navegação contextual.** O menu lateral já tem três níveis (global,
  projeto, orçamento), marca o item ativo e respeita as permissões.

Conclusão: o trabalho é de **consolidação e hierarquia**. Não é preciso
trocar a base visual nem adicionar bibliotecas.

## 3. Inventário de telas

| Nível | Tela | Rota | Componente | Prioridade |
|---|---|---|---|---|
| Global | Projetos | `/projetos` | `projects-page` | 1 |
| Global | Orçamentos | `/orcamentos` | `budgets-page` | 1 |
| Global | Materiais (SICRO) | `/materiais` | `materials-page` | 3 |
| Global | Pesquisa de preços | `/cotacao-materiais` | `materials-quotation-page` | 3 |
| Global | Ocorrências e fornecedores | `/ocorrencias` | `occurrences-page` + mapa | 3 |
| Global | BDIs cadastrados / BDI | `/bdi`, `/bdi/:id` | `bdi-page` | 3 |
| Global | Cálculo de NER | `/ner` | `ner-page` | 3 |
| Global | Itens próprios / estrutura | `/itens-proprios`, `/itens-proprios/:id/estrutura` | `own-items-page`, `own-composition-page` | 3 |
| Global | Equipes | `/equipes` | `teams-page` | 3 |
| Projeto | Visão geral | `/projetos/:id` | `project-page` | 1 |
| Projeto | Equipe do projeto | `/projetos/:id/equipe` | `project-team-page` | 3 |
| Projeto | Preços dos itens próprios | `/projetos/:id/itens-proprios` | `project-own-prices-page` | 3 |
| Orçamento | Serviços e composições | `/orcamentos/:id` | `budget-page` (+ 2 formulários) | 1 |
| Orçamento | Composição | `/orcamentos/:id/composicoes/:code` | `composition-page` + árvore + painel | 1 |
| Orçamento | Plano de trabalho / cronograma do plano | `/orcamentos/:id/planos-trabalho` | `work-plans-page`, `timeline-page` | 2 |
| Orçamento | BDI, NER e FIT do orçamento | `…/bdi`, `/ner?orcamento=`, `…/fit` | `budget-bdi-page`, `ner-page`, `budget-fit-page` | 2 |
| Orçamento | Cotações | `…/cotacoes` | `budget-quotations-page` | 2 |
| Orçamento | Valores de insumo | `…/valores-insumo` | `budget-input-values-page` | 2 |
| Orçamento | Materiais asfálticos | `…/materiais-asfalticos` | `bituminous-materials-page` | 2 |
| Orçamento | Transportes e mobilização | `…/transportes`, `…/mobilizacao` | `budget-transports-page`, `budget-mobilization-page` | 3 |
| Orçamento | Curva ABC | `…/curva-abc` | `abc-compositions-page` + gráfico | 2 |
| Orçamento | Cronograma | `…/cronograma` | `timeline-page` + curva | 3 |
| Orçamento | Comentários | `…/comentarios` | `budget-comments-page` | 3 |

Maiores templates: `budget-page` (831 linhas), `composition-panel` (708),
`bituminous-materials-page` (672), `materials-quotation-page` (642) e
`work-plans-page` (594).

## 4. Problemas encontrados

Cada item diz onde está, para conferir antes de corrigir.

### 4.1 Navegação e contexto

| # | Problema | Evidência |
|---|---|---|
| N1 | Não há breadcrumb em nenhuma tela. A barra superior mostra só o nome da seção ("Orçamentos", "Composições"), que repete o h1. | `app.component.html` (`current-section`); 0 ocorrências de `breadcrumb` |
| N2 | A volta ao nível de cima é um botão diferente em cada tela ("← Projeto", "← Orçamento", "Serviços do orçamento"), longe das ações. | `budget-page`, `composition-page`, `work-plans-page`, `abc-compositions-page`, `bituminous-materials-page` |
| N3 | O eyebrow das listas diz "ENG-APP", que não informa nada. | `projects-page`, `budgets-page` |
| N4 | No celular, o botão "Aparência" vira só o ícone "‹", sem significado visível. | `app.component.scss:225` |
| N5 | No menu, os rótulos de grupo ("Preços", "Orçamentos do projeto") têm peso parecido com o dos itens, e os nomes longos de projeto e orçamento são cortados sem dica. | `sidebar`, `budget-nav` |

### 4.2 Hierarquia da tela do orçamento (prioritária)

| # | Problema | Evidência |
|---|---|---|
| O1 | Dez cartões de mesmo peso misturam identificação (rodovia, UF, data-base, metodologia, sistema, status) com resultado financeiro (custo direto, BDI, total). O **total com BDI** não se destaca. | captura `desk-orcamento` |
| O2 | O seletor "Quantidades" (manual / soma dos planos) é um `<select>` nativo dentro de um cartão de indicador, com o link "Planos de trabalho" embaixo. | `budget-page.component.html` |
| O3 | Subtítulo "— · DF · 01/2017": o traço da rodovia vazia aparece como dado. | idem |
| O4 | "Excluir orçamento" fica colado ao botão primário "Ativar orçamento". | idem |
| O5 | Na tabela de serviços, a quantidade fica alinhada à esquerda, há uma coluna "AÇÃO" vazia no modo planos, e o aviso "As quantidades são a soma…" encosta na borda do cartão, sem margem. | idem |
| O6 | No celular, o total só aparece depois de oito cartões empilhados (cerca de 1.000 px de rolagem). | captura `mob-orcamento` |

### 4.3 Composição (prioritária)

| # | Problema | Evidência |
|---|---|---|
| C1 | O código e a descrição aparecem duas vezes: no h1 da página e no título do painel "Composição principal". | `composition-page` + `composition-panel` |
| C2 | A árvore tem altura fixa: com poucos nós, sobra metade do painel vazio; o painel de resultado rola por dentro. | captura `desk-composicao` |
| C3 | Os totais dos grupos usam 4 casas ("R$ 0,0000", "R$ 41,0000") ao lado do custo unitário com 2 ("R$ 142,00 / dm³"). | `composition-panel` |
| C4 | Na árvore, o tipo de nó (auxiliar, tempo fixo, transporte) aparece só como texto miúdo embaixo. | `composition-tree-node` |
| C5 | O parâmetro se chama "Produtividade" no painel e "Produção" na estrutura própria (o mesmo campo). | `composition-panel`, `own-composition-page` |

### 4.4 Tabelas

| # | Problema | Evidência |
|---|---|---|
| T1 | Quatro invólucros de tabela: `.table-scroll` (21 telas), `.table-wrapper` (4), `.table-container` (1) e a tabela solta no cartão. | contagem nos templates |
| T2 | `scope="col"` só em 9 das 26 telas com tabela; nenhuma tem `<caption>` ou rótulo acessível. | idem |
| T3 | Alinhamento numérico misto: à esquerda (quantidade no orçamento, projetos), centralizado (composição) e à direita (cotações, ABC). | capturas |
| T4 | Coluna de ações: "AÇÃO" ou "AÇÕES", links "Abrir Excluir" colados sem separação, perigo só pela cor do texto. | `project-page`, `projects-page`, `budgets-page` |
| T5 | Na Curva ABC, a última coluna (custo total) fica cortada a 1440 px sem indicação de rolagem. | captura `desk-abc` |
| T6 | No celular, as tabelas espremem as colunas (o código "E2E-XDB" quebra em duas linhas) em vez de rolar na horizontal. | captura `mob-projetos` |

### 4.5 Ações, abas e formulários

| # | Problema | Evidência |
|---|---|---|
| A1 | Dois estilos de abas: segmentado (Curva ABC) e botões com borda (Cotações). | `abc-compositions-page`, `budget-quotations-page` |
| A2 | Ação destrutiva ora é botão (`.danger-action`), ora link vermelho ("Excluir" no grupo, "Excluir plano"). | `work-plans-page`, `project-page` |
| A3 | Botão desabilitado ("Excluir projeto" sem permissão) parece só um rosa mais claro: não se lê como indisponível, nem diz por quê. | captura `desk-projeto` |
| A4 | Os formulários de várias colunas não marcam campos obrigatórios (`required` em 23 telas, sem indicação visual comum) e misturam ajuda longa no topo com campos. | `work-plans-page`, `bituminous-materials-page` |

### 4.6 Estados de interface

| # | Problema | Evidência |
|---|---|---|
| E1 | O padrão `.alert--*` / `.state-message` está bem difundido, mas ainda há classes locais (`row-error`, `error-message`). | `bituminous-materials-page`, `composition-structure-editor` |
| E2 | `aria-busy` só em 2 telas: durante o carregamento, a região não informa que está ocupada. | contagem |
| E3 | A mesma mensagem longa se repete em cada linha da tabela (ex.: "Sem transporte calculado…" e "A ANP não tem preço…" em todos os materiais). | captura `desk-asfalticos` |
| E4 | O aviso do cálculo do orçamento aparece de novo, igual, na Curva ABC, no meio do gráfico. | captura `desk-abc` |

### 4.7 Telas longas

| # | Problema | Evidência |
|---|---|---|
| L1 | Materiais asfálticos: cinco seções empilhadas (parâmetros, origens, substituição, composições, preços) e 3.858 px de altura. O resultado principal, os preços por origem, está no fim. A tabela da seção de composições estreita a coluna do material. | captura `desk-asfalticos` |
| L2 | Plano de trabalho: três blocos de texto explicativo antes do primeiro dado; "Salvar plano" como botão secundário e "Excluir plano" como link. | captura `desk-planos` |

### 4.8 Responsividade

| # | Problema | Evidência |
|---|---|---|
| R1 | Só quatro `@media` globais e uma em tela (cronograma). Não há pontos de quebra definidos como tokens. | `src/styles` |
| R2 | Cabeçalho da página: no celular, as ações quebram em três linhas antes do conteúdo. | `mob-orcamento` |
| R3 | Os cartões de indicador ficam um por linha no celular (`minmax(200px, 1fr)`). | `_layout.scss:227` |

## 5. Plano de execução

Regras de todas as fases: **só template, SCSS e lógica de apresentação**.
Nenhuma chamada HTTP, rota, validação, permissão ou cálculo muda. Cada fase
é um commit no `main`, verificado com build, lint, Karma e comparação de
capturas antes/depois.

### Fase 2 — Padronização (camada comum)

| Item | O que muda | Corrige |
|---|---|---|
| P1 | **Breadcrumb no shell**, no lugar do `current-section`. Usa o que o menu já carrega (projeto e orçamento abertos) e só leva a rotas existentes. Componente pequeno em `layout/`. | N1, N2 |
| P2 | **Tabela:** um só invólucro (`.table-scroll`, com sombra indicando rolagem), números à direita via `.numeric`, coluna de ações com espaçamento e sem cabeçalho vazio, `scope="col"` e `aria-label` em todas. | T1–T6 |
| P3 | **Ações:** ordem fixa no cabeçalho (secundárias, primária, destrutiva separada por divisória), destrutiva sempre como botão, desabilitado legível com `title` explicando. | O4, A2, A3 |
| P4 | **Abas:** um só estilo (`.tabs`, o segmentado), com `role="tablist"`. | A1 |
| P5 | **Indicadores:** variante `.summary--financial` (custo direto, BDI e total, com o total em destaque) e grade de 2 colunas no celular. | O1, R3 |
| P6 | **Estados:** `aria-busy` nas regiões que carregam; classes locais trocadas por `.alert--*` / `.field-error`; marca visual de campo obrigatório no `_forms.scss`. | E1, E2, A4 |
| P7 | **Pontos de quebra** como tokens (1280, 1024, 768, 480) e regras do cabeçalho da página e dos formulários em `_layout.scss`. | R1, R2 |

### Fase 3 — Telas prioritárias

1. **Navegação:** breadcrumb aplicado, eyebrows "ENG-APP" trocados pelo
   nível real, rótulo do botão de aparência no celular, peso dos grupos do
   menu e nome completo no `title` dos itens cortados.
2. **Projetos e projeto:** tabela padronizada, ações separadas e o indicador
   "Orçamentos" em largura proporcional. No projeto, dados, equipe e
   orçamentos em regiões claras.
3. **Orçamentos:** tabela padronizada, situação como badge e o total à
   direita.
4. **Orçamento:** seis regiões nesta ordem:
   1. identificação (título, situação em badge, ações);
   2. faixa financeira (custo direto, BDI, **total**);
   3. informações gerais compactas (rodovia, UF, data-bases, metodologia,
      sistema e quantidades, com o seletor estilizado);
   4. avisos do cálculo;
   5. serviços, com o grupo destacado como linha de agrupamento e números à
      direita;
   6. finalização.
   Todas as operações continuam onde o usuário as procura hoje.
5. **Composição:** título só no cabeçalho da página, árvore com altura do
   conteúdo e fixa ao rolar, tipo do nó como badge, totais de grupo com a
   mesma precisão do custo unitário (o valor de cada linha mantém 4 casas,
   como no SICRO) e rótulo único "Produção".

### Fase 4 — Demais telas

Na ordem: materiais asfálticos (L1: a tabela de preços sobe para logo após
os parâmetros; as mensagens repetidas viram uma nota por material; as
seções longas ganham um índice no topo), plano de trabalho (L2), Curva ABC
(E4, T5), BDI / FIT / NER (parcelas, parâmetros e fórmulas com o mesmo
padrão de tabela e de valor), Cotações, Valores de insumo, Materiais e
Pesquisa de preços (referência do SICRO × valor aplicado ao orçamento com
o mesmo par de estilos), cronograma, mobilização, transportes, ocorrências,
itens próprios, equipes e comentários.

### Fase 5 — Validação

- `ng build`, `ng lint` e Karma (hoje 457 testes passando). Ajusto as specs
  que dependem de seletores ou textos de apresentação, sem perder a
  verificação.
- Capturas das mesmas 16 telas em desktop e celular, antes e depois.
- Roteiros Playwright das operações principais: criar e editar serviço e
  composição, cotação, substituição, plano, BDI, finalização.
- Navegação por teclado (Tab e foco visível) nas telas prioritárias.
- Atualização do `DESIGN_SYSTEM.md` com os padrões novos e um registro das
  decisões neste arquivo.

## 6. Decisões pedidas antes de começar

1. **Botões "← Projeto" / "← Orçamento":** proponho trocá-los pelo
   breadcrumb, que leva aos mesmos destinos. A alternativa é manter os dois.
2. **Ações destrutivas no cabeçalho** (excluir orçamento, excluir projeto):
   proponho mantê-las visíveis, separadas das demais por uma divisória. A
   alternativa é um menu "Mais ações", que poupa espaço mas esconde a ação.
3. **Materiais asfálticos:** proponho reordenar as seções e pôr um índice no
   topo, na mesma página. A alternativa são abas (Parâmetros, Origens,
   Preços, Composições), mais curta mas com mais cliques.

## 7. Recomendações futuras (fora deste trabalho)

Precisam de dado novo, backend ou funcionalidade nova, por isso **não**
serão implementadas aqui.

- **Total na lista de orçamentos:** a lista mostra "—" no rascunho porque o
  total só existe depois do cálculo. Exibi-lo exige guardar ou calcular o
  total no backend.
- **Descrição das composições próprias na Curva ABC:** hoje aparece o código
  (PC-0004) no lugar da descrição. Exige o budget-engine enviar a descrição
  do item próprio.
- **Busca e filtros nas listas** de projetos e orçamentos, e ordenação por
  coluna: são funcionalidade nova.
- **Frete dos asfálticos** com os valores de insumo do orçamento, para a
  coluna de transporte bater com a composição auxiliar (pendência já
  levantada).
- **Paginação no servidor** das listas grandes (materiais, origens).

## 8. Execução (dezembro de 2026)

Decisões da seção 6 aprovadas como propostas: breadcrumb no lugar dos
botões de voltar, ações destrutivas visíveis com divisória, e índice no
topo dos materiais asfálticos (sem abas).

Commits no `main`: `4a2572e` (fase 2), `ec953c1` (fase 3), `3380c27`
(fase 4) e este documento (fase 5). Nenhuma API, rota, regra, validação,
permissão, cálculo ou persistência mudou.

### A. Melhorias implementadas

| Item | O que mudou | Onde |
|---|---|---|
| N1 | Breadcrumb no cabeçalho do app (Projetos › projeto › orçamento › tela), com os nomes que o menu já carrega; enquanto não chegam, "Projeto 3" / "Orçamento 12". No celular, mostra só os dois últimos níveis. | `layout/breadcrumb/`, `core/navigation/navigation-context.service.ts`, `sidebar.component.ts` |
| N2 | Botões "← Projeto", "← Orçamento", "← Plano de trabalho" e "Serviços do orçamento" retirados de 18 telas. O breadcrumb leva aos mesmos destinos, inclusive ao plano escolhido (`?plano=`). Os links "Voltar para…" dos estados de erro ficaram. | telas do orçamento, NER, BDI, itens próprios |
| N3 | Listas de projetos e orçamentos sem o eyebrow "ENG-APP". | `projects-page`, `budgets-page` |
| N4 | Ícones de aparência em SVG (o glifo virava "‹" no celular). | `app.component.html` |
| O1, O6 | Total com BDI primeiro e em destaque, depois custo direto e BDI; dados de identificação num cartão compacto em lista. No celular, o total aparece logo abaixo do título. | `budget-page` |
| O2 | Seletor "Quantidades" com o estilo de campo do sistema, no cartão de dados, com o link para os planos ao lado. | `budget-page` |
| O3 | Subtítulo sem "—" quando a rodovia está vazia; status em selo ao lado do título. | `budget-page` |
| O4 | Divisória antes de "Excluir orçamento" e de "Excluir projeto". | `budget-page`, `project-page` |
| O5 | Quantidade e contagem à direita; coluna de ações só para quem edita a estrutura; aviso dos planos com respiro. Nas composições do serviço, valores à direita. | `budget-page` |
| C1 | O painel da composição principal não repete o título da página: mostra só o custo unitário. | `composition-panel` (`showTitle`), `composition-page` |
| C5 | "Produção da equipe" no painel (era "Produtividade"). | `composition-panel` |
| T1 | Um só invólucro de tabela nos templates: `.table-scroll`. | todos os templates |
| T2 | `scope="col"` em todos os cabeçalhos de coluna (236 células em 17 arquivos). | todos os templates |
| T3 | Valores à direita: orçamentos, projeto, lista de projetos, serviços e composições do orçamento, tabelas da composição, BDIs do orçamento. | idem |
| T4 | Coluna de ações estreita e à direita (`.col-actions`), com `aria-label` que diz o alvo ("Abrir orçamento 1"). | listas, projeto, orçamento, equipes, BDIs |
| T5 | Sombra na borda das tabelas enquanto houver colunas fora da vista. | `_layout.scss` |
| T6 | No celular, a tabela rola na horizontal (largura mínima de 36rem); o nome do orçamento é link, para abrir sem rolar até a coluna de ação. | `_layout.scss`, `budgets-page` |
| A1 | Cotações usa as abas segmentadas padrão (`.tabs`, `role="tablist"`, `aria-selected`). | `budget-quotations-page` |
| A3 | Botão desabilitado em cinza legível; o motivo continua no `title`. | `_buttons.scss` |
| E3 | Composições próprias dos asfálticos: uma nota única no lugar do texto repetido em cada material (o detalhe fica no `title`). | `bituminous-materials-page` |
| L1 | Materiais asfálticos: índice das seções no topo (rola e leva o foco, sem trocar a rota); preços por origem logo depois das distâncias; a coluna das composições quebra linha em vez de sair da tela. | `bituminous-materials-page` |
| R2 | Ações do cabeçalho alinhadas à esquerda e em largura total no celular. | `_layout.scss` |
| R3 | Resumos em duas colunas no celular, em todas as telas. | `_layout.scss` |
| — | Curva ABC: valor total primeiro e em destaque. | `abc-compositions-page` |
| — | Padrões novos documentados no DESIGN_SYSTEM.md (seção 8.1): breadcrumb, tabelas, ações, abas, indicadores financeiros, `aria-busy`, marcador de obrigatório, formulários no celular. | `docs/DESIGN_SYSTEM.md` |

### Validação

- `ng build` e `ng lint` sem erros.
- Karma: 464 testes passando, 7 deles novos para a trilha do breadcrumb. Dois testes mudaram porque checavam os botões de voltar retirados: o cronograma do plano e a tela de BDI do orçamento.
- Capturas antes e depois de 16 telas, a 1440×900 e a 390×844. Na comparação, nenhuma tela ficou mais larga que a janela.
- O índice dos asfálticos foi testado no navegador: rola até a seção, leva o foco e mantém a URL.

### A2. Segunda rodada (pendências da primeira lista B)

| Item | O que mudou | Onde |
|---|---|---|
| A2, L2 | "Excluir plano" virou botão `.danger-action`, à esquerda e longe de "Salvar plano", que passou a ser a ação principal do formulário. A explicação sobre grupos e serviços saiu do cabeçalho e foi para a seção dos planos; o cabeçalho ficou com o orçamento e o NER. As ações dos grupos dizem o alvo (`aria-label`). | `work-plans-page` |
| A4 | 30 campos obrigatórios marcados com `*` (`.required-mark`) e `aria-required="true"`. A marca segue os `Validators.required` de cada formulário, campo a campo. Ficaram de fora o login e o código de verificação, que têm um campo só. | cadastros de projeto, orçamento, serviço, grupo, composição, cronograma, fornecedores, locais e cotações |
| E1 | `row-error`, que era local, virou `.field-warning` global para avisos de linha; o erro do formulário de composição usa `.field-error`. | `_layout.scss`, `bituminous-materials-page` |
| E2 | 14 mensagens de carregamento com `role="status"`. `aria-busy` nas tabelas que recarregam: Curva ABC (composições e insumos) e lista de cotações. | templates |
| E4 | Na Curva ABC, os avisos do cálculo ficaram recolhidos ("N aviso(s) do cálculo do orçamento"); abrem com um clique. | `abc-compositions-page` |
| T3 | Cabeçalhos numéricos alinhados à direita, como os valores, na Curva ABC (composições e insumos) e na tabela de estações do NER. Uma varredura automática não achou mais cabeçalho desalinhado do valor. | `abc-compositions-page`, `ner-page` |
| — | Transportes: a lista de pendências ganhou o recuo do cartão. | `budget-transports-page` |

### B. Pendências e melhorias futuras recomendadas

- **C3 (casas decimais):** os totais dos grupos da composição ficaram com
  4 casas, de propósito. São a soma de linhas com 4 casas, como no SICRO.
- **N5, C2, C4:** o peso dos rótulos de grupo no menu, a altura da árvore e o
  tipo de nó como selo continuam como estavam. São ajustes finos sem
  problema de uso confirmado.
- **Seção 7:** total na lista de orçamentos, descrição das composições
  próprias na Curva ABC, busca e filtros nas listas, frete dos asfálticos
  com os valores de insumo do orçamento e paginação no servidor. Precisam
  de backend ou são funcionalidade nova, fora do escopo de UX.
