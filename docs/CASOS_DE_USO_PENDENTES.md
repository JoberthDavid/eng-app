# Casos de uso pendentes — inventário e checklist

Levantamento feito em 12/12/2026 percorrendo as rotas do eng-app e, para
cada caso de uso, os cinco sistemas sempre na mesma ordem. Atualizado em
17/12/2026, depois do caso de uso 14 e de uma avaliação do código dos
cinco sistemas (Volta 4: testes, lint, build, teste de ponta a ponta das
telas e revisão), que gerou as fases de revisão R1 a R3.

```
pricebook-engine → composition-engine → budget-engine → manifold-api → eng-app
```

A análise foi feita em espiral: cada volta passa pelos cinco sistemas, mas
num nível mais fundo que a anterior.

1. **Volta 1, rotas:** o que cada tela do eng-app mostra e de onde vêm os
   dados (API real, dados de demonstração no front, cálculo no front).
2. **Volta 2, suporte:** o que cada sistema já tem para aquele caso de uso
   (modelo, endpoint, operação no gateway, chamada no front).
3. **Volta 3, dependências:** que caso de uso precisa de outro antes, para
   a ordem de implementação.
4. **Volta 4, código:** testes, lint e build de cada sistema, todas as
   telas abertas no navegador (computador e celular) e revisão do código;
   os problemas viram as fases de revisão R1 a R3.

Os casos de uso estão numerados **do mais fácil para o mais difícil**. Ao
implementar um, marque os itens e atualize a tabela de situação.

Legenda: ✅ pronto · 🟡 parcial · ❌ não existe · — não se aplica

---

## Volta 1: rotas do eng-app

| Rota | Tela | Origem dos dados hoje |
|---|---|---|
| `/login`, `/2fa` | Login e segundo fator | ✅ manifold-api |
| `/convite`, `/esqueci-senha`, `/redefinir-senha` | Convite e senha | ✅ manifold-api (UC 14) |
| `/equipes`, `/projetos/:id/equipe` | Equipes e equipe do projeto | ✅ manifold-api, budget-engine (UC 14); no menu "Cadastros e referências" (R1) |
| `/projetos`, `/projetos/:id` | Projetos e orçamentos do projeto | ✅ budget-engine (criar, listar, editar, excluir) |
| `/orcamentos`, `/orcamentos/:id` | Orçamento: serviços, composições, status, custos | ✅ budget-engine, composition-engine, pricebook |
| `/orcamentos/:budgetId/bdi` | BDIs do orçamento | ✅ budget-engine (UC 5) |
| `/orcamentos/:budgetId/comentarios` | Comentários do revisor | ✅ budget-engine (UC 14) |
| `/orcamentos/:budgetId/composicoes/:code` | Detalhe da composição e filhas | ✅ composition-engine, pricebook |
| `/bdi`, `/bdi/:id` | Cadastro de BDI e método | ✅ budget-engine grava e calcula (UC 5); no menu (R1); `/bdi/:id` só para quem edita BDI |
| `/ner` | Nível de esforço de roçada | ✅ budget-engine calcula e vincula ao orçamento; estações no pricebook (UC 4) |
| `/ocorrencias` | Mapa, cadastro de fornecedores e locais | ✅ budget-engine (UC 15: cadastro pela tela, ponto marcado no mapa, materiais pelo código SICRO; Revisor só consulta) |
| `/materiais` | Catálogo de materiais | ✅ pricebook (UC 2); no menu (R1) |
| `/orcamentos/:budgetId/curva-abc` | Curvas ABC de composições e de insumos (materiais, equipamentos, mão de obra) | ✅ budget-engine, composition-engine, pricebook (UC 3 e 7) |
| `/orcamentos/:budgetId/cronograma` | Cronograma físico-financeiro e curva S | ✅ budget-engine (UC 6) |
| `/cotacao-materiais` | Materiais cotados com reajuste por índice, comparação com o SICRO e preço posto na obra | ✅ budget-engine, pricebook, composition-engine (UC 8 e 8b) |
| `/orcamentos/:budgetId/transportes` | Relatório auxiliar de transportes: rotas por serviço, momento e DMT, forma de orçar | ✅ budget-engine, composition-engine (UC 10) |
| `/orcamentos/:budgetId/mobilizacao` | Mobilização e desmobilização de equipamentos: rota da base até a obra, modo e transportador por equipamento | ✅ budget-engine, pricebook, composition-engine (UC 16); a antiga `/transportes` (demonstração) saiu e redireciona para `/orcamentos` |
| `/orcamentos/:budgetId/fit` | FIT do orçamento: trechos com VMD, centros urbanos, composições marcadas e o FIT resultante (a marca fica na coluna FIT da tela do orçamento) | ✅ budget-engine, composition-engine (UC 9); a antiga `/fit` (demonstração) saiu e redireciona para `/orcamentos` |
| `/orcamentos/:budgetId/materiais-asfalticos` | Materiais asfálticos: preço posto na obra por origem e a adotada | ✅ budget-engine, pricebook, composition-engine (UC 11); `/materiais-asfalticos` sem orçamento só orienta a abrir um |
| `/orcamentos/:budgetId/planos-trabalho` | Planos de trabalho (PATO), com cronograma em `…/planos-trabalho/:planId/cronograma`; `plano-anual` redireciona | ✅ API (UC 12) |

## Volta 2: o que cada sistema já tem

- **pricebook-engine:**
  - Catálogo SICRO por data-base (itens, descrições, valores monetários).
  - Estrutura das composições, um analítico por data-base, sem misturar meses.
  - Busca de itens por código ou descrição.
  - Valores monetários com busca por código ou descrição, descrição na
    resposta e paginação (UC 2).
  - Estações pluviométricas da DNIT 182/2018, usadas no NER (UC 4).
  - Índices de reajustamento do DNIT (app `indices`, 33 séries), usados no
    reajuste das cotações (UC 8).
  - Massa por unidade dos materiais e a composição de transporte que o
    SICRO usa para cada um em cada via (`/massas-unitarias/`), usadas no
    frete da cotação (UC 8b).
  - Preços de asfálticos da ANP (app `anp`): preço por UF e região e por
    mês, sem ICMS, PIS/Pasep e Cofins, com histórico de revisões e 14
    materiais SICRO mapeados aos produtos ANP, alíquotas de ICMS por UF e
    origens (refinarias e distribuidoras), editados no admin e lidos pelo
    budget-engine (UC 11).
  - Sem dados de tráfego (VMD).
- **composition-engine:**
  - Cálculo simples e detalhado e explosão de insumos.
  - Valorização dos insumos da composição, com o FIC à parte (UC 7).
  - Usa estrutura e preços com datas-base separadas e ON/DS.
  - Fatores de transporte (LN/RP/PV/FO) por item transportado, consolidados de todos os níveis da árvore (UC 10). As distâncias ficam no budget-engine.
  - Aceita o FIT (`fit_percentage`) no contexto do cálculo e soma o custo do FIT em cada nó da árvore (UC 9). Não aceita overrides.
- **budget-engine:**
  - Projetos, orçamentos, serviços e composições (CRUD completo), com
    transições de status e orçamento finalizado só leitura (409).
  - Uma data-base de referência por composição no orçamento.
  - `calcular-orcamento` pelo gateway, **com BDI** (UC 5).
  - BDI (cadastro e cálculo), NER (cálculo e vínculo ao orçamento),
    ocorrências (leitura).
  - Curvas ABC de composições e de insumos (UC 3 e 7).
  - Cronograma físico-financeiro (UC 6).
  - Cotações de materiais com API (UC 8): CRUD, reajuste por índice
    (IGP-DI por padrão), comparação com o SICRO e pesquisa de preços do
    orçamento.
  - Transportes do orçamento (UC 10): rotas por serviço, momento e DMT,
    custo embutido nas composições ou composições de transporte importadas
    no serviço da composição principal.
  - Cotação posta na obra (UC 8b): destino e km por via na cotação do
    orçamento (ou a rota do material no UC 10), frete pelas composições de
    transporte do SICRO e preço posto na obra.
  - Materiais asfálticos (UC 11): BDI, série e km por orçamento (origens
    lidas do pricebook), preço posto na obra por origem e a adotada.
  - FIT do orçamento (UC 9): trechos e centros urbanos; o FIT calculado
    vai no cálculo das composições marcadas (`fit_applies`, padrão falso).
- **manifold-api:**
  - 118 operações cadastradas pelo `configurar_ambiente_local.py`, entre elas
    o CRUD do orçamento, o BDI, o NER, as ocorrências, o cálculo do
    orçamento, as curvas ABC, o cronograma, as cotações, os índices de
    reajustamento, os transportes, os materiais asfálticos e as leituras
    do pricebook (inclusive preços da ANP e ICMS).
  - Operações do FIT (`consultar-fit-orcamento`, `gravar-fit-orcamento`) e repasse do `fit_percentage` no cálculo das composições (UC 9). Operações dos grupos de serviço e dos planos de trabalho (UC 12).
- **eng-app:**
  - Telas de projeto, orçamento, BDI, NER, materiais, curvas ABC,
    cronograma, cotação de materiais, transportes, materiais asfálticos,
    comentários, equipes, convite e senha ligadas às APIs.
  - Menu lateral por projeto (Projeto → Orçamento → Serviços →
    Composições), conforme as permissões do usuário.
  - PATO ainda com dados de demonstração. O FIT (antiga `/fit`), a
    mobilização de equipamentos (antiga `/transportes`) e as ocorrências já
    usam as APIs (UC 9, 16 e 15).

## Volta 3: dependências entre os casos de uso

```
1 Editar/excluir ─┐
2 Materiais       │
3 ABC composições ┼─► 6 Cronograma
4 NER no orçamento├─────────────────────────────► 12 PATO
5 BDI no backend ─┴─► 6 Cronograma, 7 ABC insumos, 12 PATO
7 ABC insumos
8 Cotação + reajuste + conversão ──► 8b transporte ◄── 10 Transportes
9 FIT ─────────────────────────────────────────► 12 PATO (produção)
10 Transportes ──► 11 Materiais asfálticos, 8b
13 Dados próprios do orçamento: passo 1 valores de insumo ◄── 8 Cotação
   ──► passo 2 estrutura de composição ──► passo 3 finalização (cópia de tudo)
15 Ocorrências ──► 8b e 10 (origem dos materiais), 16 Mobilização
R1, R2, R3 (revisões) ──► antes de 9 e 12, que mexem nas mesmas telas
```

## Volta 4: avaliação do código (17/12/2026)

Feita sem alterar código, no `main` de cada repositório nesta data. Os
backends rodaram com os mesmos comandos do CI; o eng-app também foi aberto
no navegador, com os cinco sistemas no ar, em todas as rotas (computador,
1440 px, e celular, 390 px).

| Sistema | Testes | Lint | Outras verificações | Resultado |
|---|---|---|---|---|
| pricebook-engine | 712 passaram (2 min 46 s) | ruff ok | `check` e migrations ok | ✅ |
| composition-engine | 302 passaram | ruff ok | — | ✅ |
| budget-engine | 453 passaram | ruff ok | `check` e migrations ok | ✅ |
| manifold-api | 376 passaram com `config.settings.test`; 27 falham com o settings de desenvolvimento (R2) | ruff ok | `check` e migrations ok; script de sincronização ok | 🟡 |
| eng-app | 183 passaram (Karma) | ng lint ok | build ok com 3 avisos: bundle inicial 523,68 kB (limite 500 kB), SCSS do PATO acima do limite, Leaflet não ESM | 🟡 |

**Teste de ponta a ponta:** as 23 rotas abriram sem erro HTTP, sem erro de
JavaScript e sem rolagem horizontal da página no celular. Avisos: chaves
duplicadas no `track` do detalhe da composição (NG0955) e erro NG04002 numa
URL inexistente (não há página "não encontrada").

**O que está bem:**

- Os quatro backends têm boa cobertura de testes, lint limpo e nenhuma
  migration pendente.
- A visibilidade por projeto do budget-engine (`security/access.py`) vale
  para todas as rotas com id na URL; comentários e cotações do orçamento
  conferem que o item é do orçamento da URL.
- O eng-app não usa `any`, passa no lint e tem testes na maioria das
  telas novas (transportes, cotação, BDI do orçamento, comentários); falta
  a de materiais asfálticos.

**Problemas encontrados:** estão nas fases de revisão
[R1](#r1-correções-visíveis-no-eng-app--prioridade-alta) (telas),
[R2](#r2-segurança-e-plataforma--prioridade-alta) (segurança e plataforma) e
[R3](#r3-dívida-técnica-do-eng-app) (dívida técnica do eng-app).

---

## Situação por caso de uso

| # | Caso de uso | Dificuldade | pricebook | composition | budget | manifold | eng-app |
|---|---|---|---|---|---|---|---|
| 1 | Editar e excluir projeto, orçamento, serviço e composição; mudar status | Fácil | — | — | ✅ | ✅ | ✅ |
| 2 | Catálogo de materiais SICRO | Fácil | ✅ | — | — | ✅ | ✅ |
| 3 | Curva ABC de composições | Fácil/médio | — | ✅ | ✅ | ✅ | ✅ |
| 4 | NER vinculado ao orçamento | Médio | — | — | ✅ | ✅ | ✅ |
| 5 | BDI calculado no backend e aplicado ao preço | Médio | — | — | ✅ | ✅ | ✅ |
| 6 | Cronograma físico-financeiro | Médio | — | — | ✅ | ✅ | ✅ |
| 7 | Curva ABC de insumos (materiais, mão de obra, equipamentos) | Médio/difícil | ✅ | ✅ | ✅ | ✅ | ✅ |
| 8 | Cotação de materiais (cadastro, reajuste por índice e comparação com o SICRO) | Médio/difícil | ✅ | — | ✅ | ✅ | ✅ |
| 8b | Cotação: transporte até a obra | Difícil | ✅ | ✅ | ✅ | ✅ | ✅ |
| 9 | FIT — Fator de Interferência do Tráfego | Difícil | — | ✅ | ✅ | ✅ | ✅ |
| 10 | Transportes (DMT e momento de transporte) | Difícil | ✅ | ✅ | ✅ | ✅ | ✅ |
| 11 | Materiais asfálticos | Difícil | ✅ | — | ✅ | ✅ | ✅ |
| 12 | Planos de trabalho (PATO) — quantidades e cronograma por plano | Muito difícil | — | — | ✅ | ✅ | ✅ |
| 13.1 | Valores de insumo do orçamento (inclui adotar cotação) | Médio | — | ✅ | ✅ | ✅ | ✅ |
| 13.2 | Estrutura de composição própria do orçamento | Difícil | — | ✅ | ✅ | ✅ | ✅ |
| 13.3 | Finalização: cópia dos dados usados e do resultado | Difícil | — | — | ✅ | ✅ | ✅ |
| 14 | Usuários: convite, senha, grupos, equipes e comentários de revisão | Médio/difícil | — | — | ✅ | ✅ | ✅ |
| 15 | Ocorrências: cadastro de fornecedores e locais pela tela, mapa | Médio | — | — | ✅ | ✅ | ✅ |
| 16 | Mobilização e desmobilização de equipamentos | Médio/difícil | ✅ | — | ✅ | ✅ | ✅ |
| 17 | Cotação: cadastrar fornecedor e local sem sair da tela | Fácil/médio | — | — | — | — | ✅ |
| 18 | Materiais asfálticos: carga das origens por shapefile (.zip) no admin do pricebook | Médio | ✅ | — | ✅ | — | ✅ |
| 19 | Itens próprios: composição, material, equipamento e mão de obra fora do SICRO | Difícil | — | ✅ | ✅ | ✅ | ✅ |

"🟡 no eng-app" quer dizer que a tela existe, mas com dados de demonstração.

Fases de revisão (Volta 4), sem caso de uso próprio:

| Fase | Assunto | Dificuldade | pricebook | composition | budget | manifold | eng-app |
|---|---|---|---|---|---|---|---|
| R1 | Correções visíveis no eng-app | Fácil/médio | — | — | ✅ | — | ✅ |
| R2 | Segurança e plataforma | Médio | ✅ | ✅ | ✅ | ✅ | ✅ |
| R3 | Dívida técnica do eng-app | Médio | — | — | — | — | ✅ |
| R5 | "Endpoint técnico não encontrado" depois de atualizar a VPS | Fácil | — | — | — | ✅ | ✅ |

---

## Checklists

Em cada caso de uso, os itens seguem a espiral:
pricebook → composition → budget → manifold → eng-app.

### 1. Editar e excluir projeto, orçamento, serviço e composição; mudar status — Fácil

**Feito.** O backend e o gateway já estavam prontos; a tela foi feita no eng-app.
A mudança de status segue as transições do budget-engine: rascunho → ativo, ativo → rascunho ou finalizado. Com o orçamento ativo, só a descrição muda.

- [x] **budget-engine:** conferir as regras já existentes: orçamento finalizado é só leitura (409), só rascunho pode ser excluído, BDI em uso não pode ser desvinculado. Nada novo esperado.
- [x] **manifold-api:** conferir que as operações existem: `atualizar-projeto`, `excluir-projeto`, `atualizar-orcamento`, `excluir-orcamento`, `atualizar-servico`, `excluir-servico`, `atualizar-composicao-orcamento`, `remover-composicao`.
- [x] **eng-app:**
  - [x] `BudgetApiService`: chamadas que faltam (serviço, composição, projeto, excluir orçamento).
  - [x] Orçamento:
    - [x] Editar e excluir serviço.
    - [x] Editar o fator e o BDI da composição.
    - [x] Remover composição.
    - [x] Recalcular depois de cada mudança (`calculateCosts()`).
  - [x] Mudar o status do orçamento: rascunho → ativo → finalizado, com confirmação ao finalizar.
  - [x] Projeto: editar e excluir; excluir orçamento em rascunho.
  - [x] Mensagens de recusa (409) do budget-engine.
  - [x] Testes de cada ação.

### 2. Catálogo de materiais SICRO — Fácil

**Feito.** A descrição vem da data-base do preço; a busca procura o termo em qualquer descrição do código. A tela abre na data-base mais recente, com 50 linhas por página.

- [x] **pricebook-engine:**
  - [x] `/valores-monetarios/`:
    - [x] Busca por código ou descrição (`search`).
    - [x] Filtro por grupo `MA` (já existe `group`).
    - [x] Descrição do item na data-base dentro da resposta.
  - [x] Paginação adequada para a tela (limit/offset).
  - [x] Testes.
- [x] **manifold-api:**
  - [x] Liberar em `buscar-valores-monetarios` os parâmetros `search`, `limit` e `offset`. `source_file` (data-base) e `source_file_uf` já estão liberados.
  - [x] ~~Ou criar a operação `listar-materiais`~~ (não foi preciso). Criada `listar-arquivos-base`, para as opções de UF e data-base.
  - [x] Teste do script.
- [x] **eng-app:**
  - [x] Trocar a demonstração do `MaterialService` pela chamada real.
  - [x] Filtros de UF e data-base com as opções vindas do pricebook (arquivos carregados).
  - [x] Busca com debounce, como na busca de composições.
  - [x] Testes.

### 3. Curva ABC de composições — Fácil/médio

**Feito.** O budget-engine calcula o orçamento gravado e monta a curva pelo custo direto. A tela mostra também o preço com BDI de cada composição.
- O item que cruza um limite fica na classe desse limite: uma composição que sozinha passa de 80 % é A, e não C.
- A descrição e a unidade vêm do pricebook (`buscar-composicoes`, em lotes de 10 códigos). Se ele falhar, a tela mostra o código.

- [x] **composition-engine:** nada novo (o custo já vem pelo cálculo).
- [x] **budget-engine:**
  - [x] Endpoint `GET budgets/<id>/abc/compositions`:
    - [x] Calcula o orçamento.
    - [x] Agrupa pela mesma composição (uma data-base por composição no orçamento).
    - [x] Soma quantidade (quantidade do serviço × fator) e custo total.
    - [x] Ordena e calcula participação, acumulado e classe A/B/C. Os limites padrão são 80/95, mudáveis por `a_limit`/`b_limit`.
  - [x] Issues do cálculo repassadas. Sem custo não há curva (`curve: null`).
  - [x] Testes.
- [x] **manifold-api:** operação `curva-abc-composicoes` (escopo `budgets:budgets:read`), mais o teste do script.
- [x] **eng-app:**
  - [x] Trocar `AbcCompositionService` (demonstração) pela chamada real.
  - [x] Tela com ordem, serviços, quantidade, custo, preço com BDI, participação, acumulado e classe. Também mostra os estados de carregando, erro (com "Tentar novamente") e sem curva, com as issues.
  - [x] Testes.

### 4. NER vinculado ao orçamento — Médio

**Feito.** O orçamento guarda um cálculo de NER (`BudgetMowingWorkload`), com o trecho do cálculo. As estações pluviométricas da DNIT 182/2018 ficam no pricebook-engine (`listar-estacoes-pluviometricas`). O budget-engine as lê pelo manifold para calcular o NER e guarda no cálculo a cópia dos dados das estações usadas. Por enquanto o NER é só referência e não altera quantidades. Ele vai ser usado no PATO (UC 12), quando as quantidades de roçada vierem de inventário × nível de esforço.

- [x] **budget-engine:**
  - [x] `GET/PUT/DELETE budgets/<id>/ner`, com corpo `{calculation_id}` no PUT. O detalhe do orçamento traz `ner` (`calculation_id`, `ner`, `location_name`).
  - [x] Orçamento finalizado recusa o vínculo e a desvinculação (409). Excluir o rascunho apaga o vínculo.
  - [x] Decisão: o NER é só referência (ver acima).
  - [x] Testes.
- [x] **manifold-api:** operações `consultar-ner-orcamento`, `vincular-ner-orcamento` e `desvincular-ner-orcamento`.
- [x] **eng-app:**
  - [x] Na tela do NER, `?orcamento=<id>` mostra o botão "Usar no orçamento" e o link de volta, como no BDI.
  - [x] No orçamento, card do NER vinculado, com "Calcular/Recalcular NER" e "Desvincular".
  - [x] Testes.

### 5. BDI calculado no backend e aplicado ao preço — Médio

**Feito.** O BDI é calculado no budget-engine (`bdi/services/bdi_calculation.py`), com a fórmula que a tela usava. Os resultados são iguais aos do front até a 4ª casa.
- A tela de BDI envia as parcelas para `calcular-bdi`, com pausa de 250 ms.
- O `calcular-orcamento` recebe o `budget_bdi_id` de cada composição e devolve `unit_price`/`total_price`, `total_price` e `total_bdi`.

- [x] **budget-engine:**
  - [x] Serviço de cálculo do BDI a partir das parcelas (`BDIQuota`: grupo, percentual, variável, base), com a mesma fórmula do front. Testes com os exemplos do front.
  - [x] `GET bdi/<id>` devolvendo também o resultado (BDI sobre CD etc.).
  - [x] `calcular-orcamento`:
    - [x] Aplicar o BDI do vínculo (`budget_bdi`) de cada composição.
    - [x] Devolver custo direto, BDI e preço com BDI por composição, serviço e orçamento.
    - [x] Composição sem BDI gera issue de aviso.
  - [x] Atualizar `openapi.yaml` e `CONTRACT_DECISIONS.md`.
- [x] **manifold-api:** nova operação `calcular-bdi` (POST /bdi/calculate). A resposta do `calcular-orcamento` só ganhou campos.
- [x] **eng-app:**
  - [x] Tela de BDI exibe o resultado do backend (remover o cálculo do front).
  - [x] Orçamento com colunas e total com BDI.
  - [x] Testes.

### 6. Cronograma físico-financeiro — Médio

Depende de: 1 (editar), 5 (preço com BDI).

**Feito.** O cronograma grava o prazo, o mês de início e o percentual de cada serviço por mês. Os valores em reais saem do cálculo do orçamento, sobre o preço com BDI; o último mês fecha os centavos.

- [x] **budget-engine:**
  - [x] Modelo `BudgetSchedule`: prazo contratual em meses e mês de início.
  - [x] Distribuição mensal por serviço em percentual (`BudgetScheduleDistribution`).
  - [x] Validação: um percentual por mês e soma de 100 % por serviço (folga de 0,01 %).
  - [x] `GET/PUT/DELETE budgets/<id>/schedule`: valores mensais e acumulados a partir do cálculo do orçamento.
  - [x] Regra de orçamento finalizado (409).
  - [x] Testes.
- [x] **manifold-api:** operações `consultar-cronograma`, `atualizar-cronograma` e `excluir-cronograma`.
- [x] **eng-app:**
  - [x] Trocar `TimelineService` (demonstração) pela API.
  - [x] Edição da distribuição mensal, com a soma por serviço e o botão "Uniforme".
  - [x] Curva S com dados reais (barras do mês e linha do acumulado, com dica ao passar o mouse).
  - [x] Testes.

### 7. Curva ABC de insumos — Médio/difícil

Depende de: 3 (mesmo formato de curva).

**Feito.** Cada composição do orçamento é explodida e valorizada no composition-engine. O budget-engine multiplica pela quantidade no orçamento, soma por insumo e classifica cada grupo (MA, MO, EQ) com a mesma regra da curva de composições. Uma chamada devolve os três grupos.

O FIC não é insumo, então sai à parte. A conciliação fecha assim: insumos + FIC + arredondamentos = custo direto do orçamento.

- [x] **pricebook-engine:** nada novo (preços por UF, sistema e data-base já existem).
- [x] **composition-engine:**
  - [x] `POST compositions/<código>/inputs`: explode e **valoriza** os insumos por unidade da composição, filhas incluídas. Equipamento sai com horas produtivas e improdutivas, CHP e CHI.
  - [x] Contexto completo: UF, sistema, data-bases de referência e monetária.
  - [x] Devolve o custo unitário, o custo dos insumos e o FIC, para conciliar.
  - [x] Testes.
- [x] **budget-engine:**
  - [x] Endpoint `GET budgets/<id>/abc/inputs?group=MA|MO|EQ`. Sem `group`, devolve os três grupos:
    - [x] Para cada composição, explosão × quantidade da composição no orçamento.
    - [x] Soma por insumo, ordena e classifica A/B/C.
  - [x] Cache da valorização de cada composição (tabela `composition_inputs_cache`). A chave é a composição no seu contexto (UF, metodologia, sistema, data-bases), não o orçamento: mudar quantidades só refaz a soma, e a mesma composição em outro orçamento não é recalculada. Vale 30 dias (`ABC_INPUTS_CACHE_TTL_DAYS`; 0 desliga). O orçamento de exemplo caiu de ~0,65 s para ~0,03 s.
  - [x] `refresh=true` recalcula tudo; `manage.py limpar_cache_insumos` apaga o cache depois de recarregar uma data-base no pricebook.
  - [x] Testes.
- [x] **manifold-api:**
  - [x] Operação `curva-abc-insumos`.
  - [x] Liberar o budget-engine (serviço) para chamar `valorizar-insumos-composicao` do composition-engine.
  - [x] Teste do script.
- [x] **eng-app:**
  - [x] Abas de materiais, equipamentos e mão de obra com dados reais. A consulta é feita uma vez, quando a primeira aba de insumos é aberta.
  - [x] Pareto, tabela (equipamento com horas e CHP/CHI) e linha de conciliação.
  - [x] Botão "Recalcular" (ignora o cache) e quantas composições vieram do cache.
  - [x] Testes.

### 8. Cotação de materiais (cadastro, reajuste e comparação com o SICRO) — Médio/difícil

O reajuste por índice, antes previsto no 8b, entrou no 8 por decisão do
usuário, com o **IGP-DI como série padrão**.

- [x] **pricebook-engine:**
  - [x] Preço SICRO do material por `buscar-valores-monetarios` (UC 2).
  - [x] Índices de reajustamento do DNIT (app `indices`, 33 séries) com o filtro `month__in` para buscar os dois meses de uma vez.
- [x] **budget-engine:**
  - [x] API de `SupplierQuotation`: cadastrar, listar, alterar situação, excluir (só se não estiver em uso). O material é o código SICRO, conferido no pricebook.
  - [x] API de `BudgetQuotation`: vincular a cotação ao orçamento com snapshot (inclusive da série) e desvincular; bloqueado com o orçamento finalizado.
  - [x] Reajuste: preço × I(mês da data-base) ÷ I(mês da cotação), na série escolhida na cotação (IGP-DI por padrão). O mês-base da série vale 100. Erros explicados: mês antes da base, índice não publicado, série descontinuada.
  - [x] Comparação do preço reajustado com o SICRO da UF e data-base (as do orçamento, na pesquisa dele). Unidade diferente: "não comparável".
  - [x] Testes (adaptadores e API).
- [x] **manifold-api:** 8 operações de cotação, 2 de índices, e permissão do budget-engine para ler valores monetários e índices no pricebook.
- [x] **eng-app:**
  - [x] Tela `/cotacao-materiais` com a API, sem mock; com `?orcamento=<id>` usa a base do orçamento e mostra a pesquisa de preços dele. Link "Cotações" na tela do orçamento.
  - [x] Formulário: busca do material no SICRO, local do fornecedor, série (IGP-DI padrão), datas, preço e documento.
  - [x] Colunas de reajuste (meses, índices, fator), preço reajustado, SICRO e diferença (▲/▼ + percentual).
  - [x] Coluna "Conversão de unidades (base SICRO)": fator informado pelo usuário (unidades cotadas por unidade do SICRO, ex.: 1,5 t/m³). Preço final = preço × conversão × reajuste; com o fator, a cotação em outra unidade passa a ser comparada.
  - [x] Sugestão do fator quando a cotação é em t ou kg: massa por unidade tirada dos analíticos do SICRO (pricebook `/massas-unitarias/`, operação `buscar-massas-unitarias`), com a origem e o aviso quando vem de outra data-base. Não sobrescreve o valor digitado.
  - [x] Testes.

Fora do escopo: o vínculo não altera o custo do orçamento (isso depende dos
overrides do UC 13). Fornecedores e locais seguem cadastrados no admin.

### 8b. Cotação: transporte até a obra — Difícil

Depende de: 8, 10.

**Feito.** Decidido com o usuário: a distância vem da cotação ou da rota do orçamento (as duas), e o custo pelas composições de transporte do SICRO.
- Frete por t = Σ km da via × custo (R$/t·km) da composição de transporte que o SICRO mais usa para o material naquela via; por unidade, × massa por unidade do SICRO.
- Preço posto na obra = preço final (convertido e reajustado) + frete. Sem conversão para a unidade do SICRO ou sem reajuste, mostra só o frete, com a mensagem.
- Como na comparação, não altera o custo do orçamento (UC 13).

- [x] **pricebook-engine:**
  - [x] Índices de reajuste (feito no UC 8).
  - [x] `/massas-unitarias/` com `transports`: a composição de transporte mais usada para o material em cada via (LN, RP, PV, FO).
- [x] **composition-engine:** nada novo (custo das composições de transporte pelo `calcular-composicao`).
- [x] **budget-engine:**
  - [x] Conversão de unidade e sugestão do fator (feitos no UC 8).
  - [x] Destino e km por via no vínculo da cotação ao orçamento (`PATCH budgets/<id>/quotations/<link_id>`), editáveis até finalizar.
  - [x] Sem km, a rota do material nos transportes do orçamento: média por via ponderada pela massa, origem e destino do serviço de maior massa.
  - [x] Frete e preço posto na obra no `GET budgets/<id>/quotations` (bloco `transport` e `transport_error`).
  - [x] Testes (domínio e API), `openapi.yaml` e `CONTRACT_DECISIONS.md` (item 33).
- [x] **manifold-api:** `atualizar-frete-cotacao-orcamento` e o budget-engine liberado para `buscar-massas-unitarias`.
- [x] **eng-app:**
  - [x] Colunas "Frete até a obra" (custo, vias e km, destino, origem da rota, detalhe por trecho) e "Posto na obra".
  - [x] Editor de destino e km por via, com "Usar rota do orçamento".
  - [x] Testes.

### 9. FIT — Fator de Interferência do Tráfego — Difícil ✅

> **Pendente do usuário: segundo método de cálculo.** Há duas formas de
> calcular o FIT. Esta entrega implementa a que foi passada (DNIT — Manual
> de Custos de Infraestrutura de Transportes, Anexo 01/2017, Gráfico 01).
> O usuário vai passar a segunda forma, **mais atual**. Onde ela entra:
> - budget-engine, `fit/domain/calculation.py`: nova chave em `METHODS` e
>   o ramo correspondente em `calculate()` (hoje recusa método desconhecido);
> - `BudgetFit.method` já grava o método escolhido por orçamento (o padrão
>   continua o atual até se decidir qual vale para orçamentos novos);
> - a tela lista os métodos que a API devolve em `methods`: nada a mudar
>   no eng-app além de campos novos, se o método pedir outros dados.

Método implementado (reconstruído dos valores do exemplo da antiga tela de
demonstração, que bate com todos eles):

1. VMD projetado = VMD contado × (1 + g)^(ano alvo − ano da contagem),
   g = 3% ao ano por padrão, arredondado para inteiro.
2. FIT do trecho (%) = (VMD − 2000) ÷ 600; zero abaixo de 2000 veículos.
3. FIT ponderado = Σ (extensão do trecho ÷ extensão total) × FIT do trecho.
4. Centros urbanos = Σ (perímetro urbano ÷ extensão total) × fator
   (0 a 5%, padrão 5%).
5. FIT resultante = FIT ponderado + centros urbanos. Cada linha é
   arredondada a 4 casas (fração) antes de somar, como na planilha: assim
   o exemplo dá 1,78% + 0,15% = 1,93%.

Aplicação: como o FIC, custo do FIT = custo unitário de execução × FIT,
somado ao custo operacional de **cada nó** da árvore (principal, auxiliares
e tempos fixos), igual ao "Custo do FIT" dos relatórios analíticos do SICRO.
Quem recebe o FIT: cada composição do orçamento tem um checkbox "FIT" (coluna
na tela do orçamento), marcado pelo usuário e **desmarcado por padrão**. A
curva ABC de insumos deixa o FIT de fora, como o FIC.

Onde fica a marca (decidido em 18/12/2026): na **composição do orçamento**
(`BudgetComposition.fit_applies`), o vínculo serviço × composição, e não:
- no **serviço**, como na primeira versão: obrigaria a marcar o serviço
  inteiro, e um serviço pode juntar composições feitas com e sem tráfego;
- na **composição do catálogo** (pricebook): o FIT depende do local da obra,
  não da composição; a mesma composição tem FIT numa obra e não em outra;
- no **FIT do orçamento** (`BudgetFit`, lista de composições): separaria a
  marca da linha que o usuário vê, e ela não sairia junto quando a
  composição é removida.
Como a marca é do vínculo, a mesma composição pode ter FIT num serviço e não
em outro. A tela do FIT só lista as marcas, para conferência. A seleção por
serviço (`all_services`, `services`) saiu.

Premissas a confirmar com o usuário:
- A reta do gráfico só foi conferida entre VMD 2796 e 3883 (faixa do
  exemplo); fora dela o cálculo avisa (`FIT_CURVE_UNCHECKED`).
- Em 4 dos 11 trechos do exemplo a projeção difere em 1 veículo da planilha
  (arredondamento da planilha original); o FIT dos trechos não muda.
- O FIT entra em todos os nós da árvore, como o FIC.
- O FIT entra em toda a árvore da composição marcada (auxiliares e tempos
  fixos incluídos), não em auxiliares escolhidas uma a uma.

- [x] **pricebook-engine:** nada novo. Não há fonte de VMD por segmento SNV
  nem de perímetros urbanos acessível: trechos e cidades são informados no
  orçamento.
- [x] **composition-engine:**
  - [x] `fit_percentage` (0 a 1) no contexto do cálculo; `fit_cost` e `fit_percentage` nos custos e na valorização de insumos.
  - [x] Testes (todos os nós, sem FIT igual ao referencial, validação).
- [x] **budget-engine:**
  - [x] App `fit`: `BudgetFit` (método, anos, crescimento), trechos (SNV, início, fim, km, VMD) e centros urbanos (cidade, perímetro, fator).
  - [x] Cálculo do FIT de cada trecho, do FIT ponderado e dos centros urbanos, com avisos.
  - [x] `GET`/`PUT budgets/<id>/fit` (409 finalizado) e `openapi.yaml`.
  - [x] `fit_applies` na composição do orçamento (padrão falso, gravado no `PATCH budget-compositions/<id>`).
  - [x] Envio do FIT no cálculo só das composições marcadas; `fit_percentage` por composição na resposta do `calcular-orcamento`.
  - [x] Testes (exemplo do manual dá 1,93%).
- [x] **manifold-api:** `consultar-fit-orcamento`, `gravar-fit-orcamento` e `fit_percentage` em `calcular-composicao`, `calcular-detalhe-composicao` e `valorizar-insumos-composicao` (91 operações); `fit_applies` no corpo de `atualizar-composicao-orcamento`.
- [x] **eng-app:**
  - [x] Coluna "FIT" na tabela de composições do orçamento: um checkbox por composição, desmarcado por padrão; marcar recalcula o orçamento. Revisor e orçamento finalizado só veem.
  - [x] Tela `orcamentos/:id/fit` (menu do orçamento, grupo Preços): parâmetros, trechos, centros urbanos, composições marcadas, resultado e avisos; Revisor só consulta.
  - [x] Composição marcada calcula com o FIT e mostra "Custo do FIT".
  - [x] A demonstração `/fit` saiu (redireciona para `/orcamentos`).
  - [x] Testes; E2E: exemplo com dois trechos e um centro urbano dá 2,12%; 0307731 vai de R$ 80,00 para R$ 80,40 com FIT; marcar 1416201 no S1 não muda a mesma composição no S2.

### 10. Transportes (DMT e momento de transporte) — Difícil ✅

Decidido com o usuário: as duas formas de orçar (transporte nas composições,
como no SICRO, ou serviços de transporte no orçamento), rota por serviço e km
informado à mão (VGeo/mapa fica para depois).

- [x] **pricebook-engine:** nada novo. `TransportItem` já traz grupo, item transportado (proprietário) e massa em t.
- [x] **composition-engine:**
  - [x] `GET /compositions/{codigo}/transports`: resolve a árvore até as folhas e soma os transportes de todos os níveis pela quantidade acumulada — fator em t por unidade da raiz, por item transportado (material ou produto de auxiliar) × transporte.
  - [x] Ferroviário com o grupo FO do SICRO (FR segue aceito).
  - [x] Testes (unitários, rota e gravados com 0919013 e 4915757).
- [x] **budget-engine:**
  - [x] Rotas por serviço e item: origem, destino e km por tipo de via (LN, RP, PV, FO).
  - [x] Relatório auxiliar: massa, momento (t·km) e DMT por serviço; DMT por material ponderada pela massa; momento por composição de transporte.
  - [x] Cache dos fatores por composição e data-base de referência.
  - [x] Modo EMBEDDED: o cálculo do orçamento soma fator × km × preço do transporte ao custo unitário das composições (`transport_unit_cost`).
  - [x] Modo SERVICES (revisto em 17/12/2026): importa as composições de transporte no serviço da composição principal (`transport_parent`), com fator = momento por unidade do serviço; cada importação refaz a anterior; voltar ao EMBEDDED apaga as importadas. Antes era um serviço novo por transporte.
  - [x] Testes.
- [x] **manifold-api:** `fatores-transporte-composicao`, `consultar-transportes-orcamento`, `atualizar-modo-transporte`, `gravar-rotas-transporte`, `gerar-servicos-transporte`.
- [x] **eng-app:**
  - [x] Tela `orcamentos/:id/transportes` (link "Transportes" no orçamento): forma de orçar, DMT por material, rotas por serviço (só as vias previstas no SICRO ficam abertas, "Copiar para todos"), momento por transporte e serviços gerados.
  - [x] Testes.
- [ ] Depois: origem e destino no mapa e distâncias pela API VGeo do DNIT; abrir o transporte na curva ABC de insumos; a tela antiga `/transportes` (mobilização de equipamentos) virou o UC 16, feito.

### 11. Materiais asfálticos — Difícil

Depende de: 10 (transporte da refinaria ou base até a obra).

Decidido com o usuário: ICMS "por dentro" e BDI (da tabela de BDI do
orçamento) sobre o preço e o frete; por orçamento; origens no admin do pricebook e km
na tela; ICMS por UF da origem.

- [x] **pricebook-engine:**
  - [x] Fonte e carga dos preços de materiais asfálticos: app `anp`, preços ANP por UF e região e por mês (sem ICMS, PIS/Pasep e Cofins), revisões registradas e 14 materiais SICRO mapeados.
  - [x] Alíquotas de ICMS por UF (`/aliquotas-icms/`, editadas no admin; vazia = não informada).
  - [x] Origens (refinarias e distribuidoras) com os materiais que fornecem (`/origens-asfalticas/`, admin).
- [x] **budget-engine:**
  - [x] App `asphalt`: por orçamento, BDI dos materiais, série do reajuste, destino e km por via de cada origem (id da origem no pricebook).
  - [x] Preço ANP (R$/t, UF da origem ou a região dela, último mês até a data-base) × reajuste ÷ (1 − ICMS) × (1 + BDI); frete do 8b com o mesmo ICMS e BDI; posto na obra; adotada = menor entre as origens com km. Substituído pela Portaria DNIT 1977/2017 (item 23).
  - [x] `GET/PATCH budgets/:id/asphalt-materials`, `PUT .../routes`; testes.
- [x] **manifold-api:** `buscar-origens-asfalticas`, `buscar-materiais-asfalticos-sicro`, `buscar-precos-asfalticos-sicro`, `buscar-aliquotas-icms` (budget-engine) e `consultar-materiais-asfalticos`, `atualizar-materiais-asfalticos`, `gravar-rotas-materiais-asfalticos`.
- [x] **eng-app:** tela `orcamentos/:id/materiais-asfalticos` (botão no orçamento) com as colunas reais, km por origem, BDI e série, detalhe do frete e a adotada; testes.
- [ ] Depois: o preço adotado substituir o custo do material nas composições (depende do 13).

### 12. Planos de trabalho (PATO) — Muito difícil ✅

Feito em 18/12/2026, na alternativa B (o plano é uma camada de quantidades
sobre a estrutura do orçamento). A primeira tentativa, com um PATO de
planos anuais que gravava as quantidades no orçamento, foi revertida.

Decisões:

1. O plano pertence ao orçamento; grupos, serviços e composições são os do
   orçamento. Incluir pela tela dos planos ou pela do orçamento dá no mesmo.
2. A fonte das quantidades do orçamento é escolha do usuário
   (`quantity_source`): **digitadas** (MANUAL) ou **soma dos planos**
   (WORK_PLANS). Na soma, a quantidade do serviço não se digita (400 no
   PATCH); ao voltar para digitadas fica a última soma.
3. Serviço com soma zero fica fora do cálculo do orçamento, com o aviso
   `SERVICE_ITEM_NOT_PLANNED` (no lugar do erro de quantidade zero).
4. Plano que repete outro conta de novo na soma.
5. Plano com nome livre e período (início e fim); nome único no orçamento.
6. Cada plano tem cronograma próprio (1:1), com as mesmas regras do UC 6
   e só os serviços que ele mede.
7. Na soma, o cronograma do orçamento é a soma, mês a mês do calendário,
   dos cronogramas dos planos, somente leitura (aviso para plano sem
   cronograma).
8. Orçamento finalizado trava os planos. Data-base de preços e NER são os
   do orçamento; o esforço pelo NER é escolhido por serviço.

- [x] **budget-engine:**
  - [x] `Budget.quantity_source`; grupos de serviço (`BudgetServiceGroup`, `group_id` no serviço).
  - [x] App `work_plans`: `WorkPlan` (nome, período, modo próprio/repetição),
    `WorkPlanService` (inventário × esforço digitado ou NER, ou quantidade direta; justificativa),
    `WorkPlanSchedule` e `WorkPlanScheduleDistribution`.
  - [x] Soma das quantidades a cada gravação (planos, medições, NER do orçamento, fonte).
  - [x] Cálculo do plano: o do orçamento com as quantidades do plano.
  - [x] Cronograma do plano e cronograma agregado do orçamento.
  - [x] Rotas no teste de acesso; openapi; testes.
- [x] **manifold-api:** `quantity_source` no orçamento, `group_id` no serviço,
  `criar/atualizar/excluir-grupo-servicos`, `listar/criar/consultar/atualizar/excluir-plano-trabalho`,
  `gravar-medicoes-plano-trabalho`, `calcular-plano-trabalho` e
  `consultar/gravar/excluir-cronograma-plano-trabalho` (104 operações; Revisor só consulta).
- [x] **eng-app:**
  - [x] Tela do orçamento: coluna e campo "Grupo", "+ Grupo", seletor "Quantidades"
    (digitadas ou soma dos planos) e quantidade travada na soma.
  - [x] Tela "Planos de trabalho" (`orcamentos/:id/planos-trabalho`): planos, medições por
    grupo com prévia, estrutura do orçamento, custos do plano e link para o cronograma.
  - [x] Cronograma do plano (`orcamentos/:id/planos-trabalho/:planId/cronograma`), na mesma
    tela do cronograma; cronograma do orçamento agregado e somente leitura.
  - [x] Removidos o serviço e os modelos de demonstração do PATO.
  - [x] Testes e E2E.

### 13. Dados próprios do orçamento (antigos 13a e 13b) — reescrito em 18/12/2026

**Mudança de desenho.** No lugar de snapshots imutáveis no pricebook e de
overrides genéricos (seções 5, 6, 8 e 9 da especificação conceitual), o
orçamento guarda **só os dados que ele muda**, em tabelas simples do
budget-engine. O resto continua vindo do SICRO (pricebook-engine). Exemplo:
usar o M1335 cotado em vez do SICRO grava uma linha com o valor do M1335 no
orçamento, e o cálculo passa a usá-la.

Decisões:

- Copia-se só a linha alterada, não a tabela inteira do SICRO.
- As cópias são do **orçamento**, não do plano de trabalho: valem para todos
  os planos, serviços e composições dele.
- Tabelas simplificadas, não réplicas dos models do pricebook: valor de
  insumo (código, grupo, classificação, valor, unidade, origem, valor SICRO
  de referência, quem e quando) e, no passo 2, estrutura de composição com
  itens.
- O composition-engine recebe as cópias no pedido de cálculo e as aplica
  por cima do SICRO; não precisa de banco próprio.
- O pricebook-engine não muda: não há snapshots nele.
- Na finalização (passo 3), o orçamento copia **todas** as linhas usadas e
  guarda o resultado calculado; finalizado não recalcula (cronograma, curva
  ABC e detalhe recalculam só sobre as cópias). Reabrir apaga as cópias.

#### Passo 1. Valores de insumo do orçamento — Médio ✅ (18/12/2026)

- [x] **composition-engine:** corpo opcional `input_values` (`code`, `value`,
  `classification` PR/IM ou nula, até 2000) em `calculate`,
  `calculate-detail` e `inputs`. O valor do orçamento substitui o do SICRO
  depois da escolha da data-base; a resposta traz `input_values_applied`.
  Equipamento: um valor por hora produtiva (PR) e improdutiva (IM).
- [x] **budget-engine:** app `input_values`, model `BudgetInputValue`
  (único por orçamento + código + classificação; EQ exige PR/IM, MA e MO não
  têm classificação).
  - [x] `GET/POST budgets/<id>/input-values`, `PATCH/DELETE input-values/<id>`.
    Material informado à mão traz descrição, unidade e valor SICRO de
    referência do pricebook (UF e data-base do orçamento); fora do SICRO, 400.
  - [x] `POST budgets/<id>/input-values/from-quotation`: **adotar cotação**.
    O valor é o preço final da pesquisa de preços (convertido para a unidade
    do SICRO e reajustado até a data-base); unidade diferente sem fator, 400.
    Adotar de novo troca o valor; digitar outro valor desfaz o vínculo.
  - [x] Os valores vão no cálculo do orçamento, dos planos, do cronograma e
    da curva ABC de insumos (que não usa o cache quando há valores).
  - [x] Orçamento finalizado: 409. Acesso pelo dono do projeto (teste de
    todas as rotas).
- [x] **manifold-api:** `calcular-composicao`, `calcular-detalhe-composicao`
  e `valorizar-insumos-composicao` repassam `input_values` no corpo.
  Operações `listar/criar/atualizar/excluir-valor-insumo` e
  `adotar-cotacao-valor-insumo` (109 operações; Revisor só consulta).
- [x] **eng-app:** tela **Valores de insumo** no menu do orçamento (Preços):
  lista com SICRO × orçamento × diferença, origem e justificativa; informar,
  alterar e voltar ao SICRO. Em **Cotações do orçamento**, botão **Adotar**
  nas cotações comparáveis com o SICRO e selo "Adotada no orçamento".
- [x] Verificado de ponta a ponta: dobrar o M0798 e o E9592 (produtivo)
  levou o plano 2026 de R$ 321,94 para R$ 562,94; a curva ABC mostra os
  valores do orçamento; adotar a cotação do M0028 gravou R$ 88,5734/m³, o
  preço final da pesquisa.
- [ ] Pendente: valor SICRO de referência para mão de obra e equipamento (o
  pricebook só tem a consulta de preços de material) e marcar, no detalhe da
  composição aberto do orçamento, os insumos com valor do orçamento
  (`input_values_applied`).

#### Passo 2. Estrutura de composição do orçamento — Difícil ✅ (18/12/2026)

- [x] **composition-engine:** corpo opcional `compositions` (até 200
  estruturas: código, produção > 0, FIC, itens EQ/MO/MA/AX/TF/LN/RP/PV/FO
  com quantidade e utilização) em `calculate`, `calculate-detail` e
  `inputs`. A estrutura do orçamento entra no lugar da do SICRO ao explodir
  a árvore (principal ou auxiliar, em qualquer nível); a resposta traz
  `compositions_applied`. Ciclo entre composições: 404 com o aviso.
- [x] **budget-engine:** models `BudgetCompositionStructure` (única por
  orçamento + código + data-base de referência; produção, FIC, justificativa
  e a estrutura do SICRO guardada para comparar) e
  `BudgetCompositionStructureItem`.
  - [x] `GET/POST budgets/<id>/composition-structures`: copiar do SICRO
    (lido do pricebook em `buscar-composicoes`); já copiada, 409; fora do
    SICRO, 400; pricebook fora do ar, 502.
  - [x] `GET/PUT/DELETE composition-structures/<id>`: o detalhe traz cada
    item marcado (igual ao SICRO, alterado, incluído), os itens do SICRO
    removidos, a produção e o FIC do SICRO e os serviços que usam a
    composição. PUT grava produção, FIC, justificativa e todos os itens;
    equipamento exige utilização de 0 a 1; a composição não pode usar a si
    mesma. DELETE volta ao SICRO.
  - [x] As estruturas vão no cálculo do orçamento, dos planos, do cronograma
    e da curva ABC (sem cache quando há estruturas). Orçamento finalizado:
    409.
- [x] **manifold-api:** os três cálculos repassam `compositions`. Operações
  `listar/copiar/consultar/gravar/excluir-estrutura-composicao` (114
  operações; Revisor só consulta); o budget-engine passou a chamar
  `buscar-composicoes` do pricebook.
- [x] **eng-app:** tela **Estruturas de composição** no menu do orçamento
  (Preços): copiar uma composição do orçamento (principal ou auxiliar) ou
  informar código e data-base; editar produção, FIC, quantidades e
  utilização, remover, restaurar e incluir itens, com a quantidade do SICRO
  e a situação de cada linha; gravar e voltar ao SICRO. Revisor e orçamento
  finalizado: só leitura.
  - [x] Depois: a tela foi aposentada. A edição fica na própria composição
    do orçamento (`/orcamentos/:id/composicoes/:codigo`): o bloco
    "Estrutura no orçamento" vale para a principal ou para a auxiliar
    escolhida na árvore; "Editar estrutura" copia do SICRO (ou abre a
    cópia), "Cancelar" sem gravar apaga a cópia recém-feita, e gravar ou
    "Voltar ao SICRO" recalcula a composição na hora. O link antigo leva
    aos serviços do orçamento.
- [x] Verificado de ponta a ponta: no 0307731 (07/2023), produção de 2 para
  1 levou o custo unitário de R$ 142,14 para R$ 162,64 (+ R$ 20,50 de
  mão de obra) e o plano 2026 de R$ 569,94 para R$ 651,94; dobrar o M0798
  somou R$ 120,41 ao custo unitário; voltar ao SICRO devolveu R$ 569,94.
- [ ] Pendente: buscar o insumo pelo catálogo ao incluir item (hoje código,
  descrição e unidade são digitados) e marcar, no detalhe da composição
  aberto do orçamento, as composições com estrutura própria
  (`compositions_applied`).

#### Passo 3. Finalização — Difícil (antigo 13a) ✅ (18/12/2026)

- [x] **budget-engine:** `POST budgets/<id>/finalization` (só orçamento
  ativo):
  1. calcula o orçamento com o SICRO do dia;
  2. copia do SICRO as estruturas de todas as composições da árvore (raízes,
     auxiliares, tempos fixos e transportes), um nível por consulta ao
     pricebook;
  3. copia o valor de todos os insumos usados (equipamento: hora produtiva e
     improdutiva);
  4. calcula de novo só com as cópias e guarda o resultado do orçamento e
     de cada plano de trabalho (`BudgetFinalization`).
  - [x] As cópias têm origem `FINALIZATION` e não entram nas listas de
    valores e estruturas (só a contagem). O que o usuário gravou não é
    copiado de novo.
  - [x] O cálculo do orçamento e dos planos finalizados devolve o resultado
    guardado; cronograma, curva ABC e detalhe da composição recalculam sobre
    as cópias.
  - [x] `DELETE budgets/<id>/finalization` reabre: apaga as cópias e o
    resultado guardado e volta a ativo; o que o usuário gravou fica.
    Finalizar pelo PATCH do status passou a ser recusado.
  - [x] `GET budgets/<id>/calculation-data`: valores e estruturas no formato
    do composition-engine, para o detalhe da composição.
  - [x] Pricebook fora do ar ou cálculo com erro: nada é gravado (502/409).
- [x] Testes: mudar um preço no pricebook não muda o finalizado; reabrir
  volta ao SICRO do dia e mantém o que o usuário gravou.
- [x] **manifold-api:** `consultar-finalizacao-orcamento`,
  `finalizar-orcamento`, `reabrir-orcamento` e
  `consultar-dados-calculo-orcamento` (118 operações; o Revisor só
  consulta).
- [x] **eng-app:**
  - [x] "Finalizar orçamento" e "Reabrir orçamento" na página do orçamento,
    com confirmação.
  - [x] Faixa com a data da finalização, as cópias feitas e os totais
    guardados.
  - [x] O detalhe da composição do orçamento passou a mandar os valores de
    insumo e as estruturas do orçamento ao composition-engine (fecha o
    pendente dos passos 1 e 2) e avisa quando o orçamento está finalizado.
  - [x] Valores de insumo (e, até ser aposentada, a tela de estruturas)
    dizem quantas cópias a finalização fez.
- [x] Verificado de ponta a ponta no orçamento 1:
  - a finalização copiou 8 valores e 6 estruturas, com total de R$ 1.139,88
    antes e depois das cópias;
  - com o preço do M0786 multiplicado por 100 no pricebook, o plano 2026
    (R$ 569,94), a curva ABC e o detalhe da 0307731 (R$ 142,00/dm³) não
    mudaram;
  - reaberto, o plano foi para R$ 959,30 e o detalhe para R$ 239,34;
    com o preço de volta, R$ 569,94 e R$ 142,00.
- [ ] Pendente: os preços da ANP dos materiais asfálticos (UC 11) e os
  valores de referência da cotação continuam lidos do pricebook no
  finalizado; a tela só os mostra, não entram no cálculo do orçamento.

### 14. Usuários, grupos, equipes e comentários — Médio/difícil ✅

Decidido com o usuário: cada um vê o que criou; a equipe (opcional, criada
por qualquer usuário) pode ser dona de um projeto; cadastro só por convite;
2FA obrigatório para todos; grupos Orçamentista, Revisor (lê e comenta) e
Cotador (só cotações); projetos antigos ficam com o usuário principal.

- [x] **manifold-api:**
  - [x] Equipe e membros; rotas `/api/auth/teams/...`.
  - [x] Convite (72 h) e redefinição de senha (1 h) por e-mail, com links para o eng-app (`ENG_APP_URL`).
  - [x] Operações liberadas por grupo (GroupTechnicalEndpoint); grupos padrão criados na sincronização.
  - [x] JWT para os motores com `email`, `teams` e `superuser`.
  - [x] Admin: convite na criação do usuário, ações de reenviar convite, redefinição e encerrar sessões.
- [x] **budget-engine:**
  - [x] Projeto com dono e equipe; tudo abaixo do projeto herda a visibilidade (404 para quem não vê).
  - [x] Comentários do orçamento (aberto, aceito, recusado, com resposta).
  - [x] Comando `atribuir_dono_projetos`; o cálculo passou a exigir autenticação.
- [x] **eng-app:**
  - [x] Telas de convite, esqueci a senha e redefinir senha.
  - [x] Menu conforme as permissões; tela Equipes; equipe no projeto.
  - [x] Comentários do orçamento; orçamento só leitura para o Revisor.
- [x] Testes.

O código do projeto, que era único no sistema todo, passou a ser único por
dono e por equipe na R2.

### 15. Ocorrências: fornecedores e locais — Médio

Concluído em 17/12/2026. As ocorrências são a origem dos materiais na
cotação (8b) e nas rotas de transporte (10).

- [x] **budget-engine:**
  - Naturezas padrão (pedreira, areal, jazida, usinas, distribuidora de asfalto, comércio, canteiro) e a rota `GET /occurrences/natures`.
  - Materiais do local pelo código SICRO (`material_codes`): descrição e unidade vêm do pricebook; código inexistente → 400, pricebook fora → 502.
  - Rota de transporte com `supplier_location_id` (local ativo; sem origem digitada, ela vira "nome — município/UF").
  - Testes (`occurrences/tests/test_uc15_api.py` e `transports/tests/test_api.py`).
- [x] **manifold-api:** consultar/criar/atualizar/desativar fornecedor, listar naturezas, criar/atualizar/desativar local. Gravação liberada ao Cotador (o Orçamentista e o admin já tinham); o Revisor só consulta.
- [x] **eng-app:**
  - [x] Mock tirado do `OccurrenceService`; o componente de lista de fornecedores que não era usado foi apagado.
  - [x] Cadastro de fornecedores (painel na página) e de locais: o clique no mapa marca as coordenadas, naturezas por caixa de seleção, materiais pela busca no SICRO.
  - [x] Editar e desativar locais na lista (com o diálogo de confirmação).
  - [x] Rotas do transporte (10): escolher o local de origem, com os que vendem o material listados primeiro. A cotação (8b) já escolhia o local.
  - [x] Testes: formulário de local, painel de fornecedores, página de ocorrências, origem nas rotas; E2E com Orçamentista e Revisor.

### 16. Mobilização e desmobilização de equipamentos — Médio/difícil

Concluído em 17/12/2026. A tela antiga `/transportes` (`TransportService`,
demonstração) foi apagada; a mobilização ficou dentro do orçamento.

**Cálculo** (por unidade de equipamento e por viagem; a desmobilização custa o mesmo):

- Em conjunto transportador: (2 × ida + carga e descarga) × CHP do
  transportador + (ida + carga e descarga) × CHI do equipamento, que fica
  parado. Um transportador leva um equipamento por viagem.
- Por meios próprios (caminhões, veículos, cavalos mecânicos): ida × CHP
  do equipamento.
- Fora da mobilização: zero (ferramentas, o que já está na obra).
- Ida = Σ km da via ÷ velocidade média da via (LN, RP e PV). As velocidades
  começam em 15, 25 e 40 km/h (as da tela antiga) e são editáveis por
  orçamento.

- [x] **pricebook-engine:** nada a mudar. Os custos horários (CHP e CHI) dos equipamentos e dos conjuntos transportadores (caminhão carroceria de 4, 9 e 15 t; cavalo mecânico com semirreboque de 35, 45, 74 e 216 t) já estavam carregados e saem pelo `buscar-valores-monetarios`.
- [x] **budget-engine:**
  - App `mobilization`: os equipamentos vêm dos insumos EQ das composições do orçamento (mesma valorização e cache da curva ABC de insumos).
  - Rota única da base até a obra; a origem pode ser um local das ocorrências (UC 15).
  - Por equipamento: quantidade, modo e transportador. O modo padrão sai da descrição SICRO.
  - `GET/PUT budgets/<id>/mobilization`; orçamento finalizado não muda (409).
  - Testes do cálculo, da API e do adaptador do pricebook.
- [x] **manifold-api:** `consultar-mobilizacao-orcamento` e `gravar-mobilizacao-orcamento`. O Revisor consulta; só o Orçamentista grava.
- [x] **eng-app:** tela `/orcamentos/:id/mobilizacao` ("Mobilização" no menu do orçamento); `TransportService`, modelos e tela de demonstração apagados (`/transportes` e `/logistics` redirecionam para `/orcamentos`); specs e E2E conferidos com conta independente.
- [x] **Composição da mobilização no orçamento (19/12/2026):** gravar a mobilização cria ou atualiza a composição própria "Mobilização e desmobilização de equipamentos" (`mobilization/compositions.py`, modelo `MobilizationComposition`, migração `mobilization/0002`): unidade un, produção 1, uma linha EQ por veículo com utilização 1 (custo horário produtivo) e horas de ida e volta: autopropelido = ida × quantidade × 2; transportador = (2 × ida + carga e descarga) × quantidade × 2, somado por código. O equipamento levado no transportador (CHI parado) não entra: a composição tem só os veículos, então ela fica abaixo do total da tela por essa parcela.
  - Na primeira vez: serviço novo `MOB` (quantidade 1, unidade un), composição com fator 1, BDI do orçamento quando há um só, e medição direta de 1 no primeiro plano de trabalho independente (de preferência um que nenhum outro repete; senão, aviso). Depois disso, gravar de novo só refaz as linhas: fator, BDI e quantidades ficam como o usuário deixar.
  - Não cria com o cálculo incompleto (sem preço) nem sem veículo que se desloque; a resposta traz o bloco `composition` com as mensagens. Os veículos da própria composição não voltam à lista de equipamentos da tela.
  - eng-app: cartão "Composição no orçamento" com o código (link para a estrutura), o serviço e o botão "Criar/Atualizar composição" (grava sem outras mudanças).

### 17. Cotação: cadastrar fornecedor e local sem sair da tela — Fácil/médio ✅

Pedido e concluído em 18/12/2026. Antes, o campo "Fornecedor e local" da
**Cotação de materiais** só listava o que já existia e mandava cadastrar
"no admin do budget-engine".

- [x] **budget-engine / manifold-api:** nada novo (criar fornecedor, criar
  local e listar naturezas já existiam desde o UC 15, com gravação para
  Cotador e Orçamentista).
- [x] **eng-app:**
  - [x] Botão "Novo fornecedor / local" ao lado do campo, só com
    `criar-local`; o Revisor não vê.
  - [x] Painel `app-quotation-new-location` logo abaixo do formulário da
    cotação (fora dele: o painel tem os próprios formulários). Fornecedor
    novo com os dados básicos (razão social, fantasia, CNPJ, telefone,
    e-mail), aberto direto quando não há fornecedor ativo; o local usa o
    mesmo `app-occurrence-location-form` do UC 15, que ganhou
    `initialSupplierId`, `initialMaterials` e `withMap`.
  - [x] O material da cotação vem marcado no local; o fornecedor recém-
    cadastrado vem escolhido.
  - [x] Ao gravar, a lista recarrega, o novo local fica selecionado e o
    resto da cotação (material, preço, datas) fica como estava.
  - [x] Sem locais, o aviso aponta para Ocorrências e fornecedores.
  - [x] Testes (Karma 400) e E2E: Orçamentista cadastrou fornecedor e
    local pela cotação e o local ficou escolhido; o Revisor não vê o botão.

### 18. Materiais asfálticos: carga das origens por shapefile no admin do pricebook — Médio ✅

Pedido e concluído em 18/12/2026, com o arquivo de exemplo da ANP
(`refinariasPoint`: 17 pontos, SIRGAS 2000 em graus, `.cst` = ISO-8859-1,
colunas SIGLA, NOME, MUNICIPIO, UF, EMPRESA, AUT_OP, FONTE etc.).

- [x] **pricebook-engine:**
  - [x] `AsphaltOrigin` ganhou tipo (refinaria, distribuidora, outra),
    código (sigla), empresa, latitude, longitude e origem do cadastro
    (digitada ou shapefile). Código único por tipo. Migration
    `0005_origens_shapefile`, sem perda das origens digitadas.
  - [x] `anp/shapefile_import.py` com `pyshp` (Python puro, sem GDAL), lido
    em memória: um `.shp` por zip com `.shx` e `.dbf`; codificação do
    `.cpg`/`.cst` (padrão Latin-1); só camada de pontos; só coordenadas em
    graus (SIRGAS 2000/WGS 84; outro datum é usado com aviso). Projeção
    (UTM) é recusada pedindo a exportação em EPSG:4674. Recusa também zip
    acima de 20 MB, caminhos com `..`, mais de um `.shp` e mais de 3.000
    pontos.
  - [x] Admin › Origens › **Importar shapefile**: envio do zip; depois a
    prévia (10 linhas) e a escolha das colunas de nome, município, UF,
    código e empresa, sugeridas pelos nomes (`NOME`, `MUNICIPIO`, `UF`,
    `SIGLA`, `EMPRESA`...), o tipo (sugerido pelo nome do arquivo), "Nome
    Próprio" para textos em maiúsculas e a opção de desativar as origens do
    mesmo tipo importadas antes e ausentes do arquivo novo.
  - [x] Gravação numa transação: reconhece a origem pelo tipo + código ou,
    sem código, por nome + município + UF (sem acento e sem caixa). A
    digitada no admin ganha código e coordenadas e mantém nome e materiais.
    Linhas com UF inválida, coordenada fora do Brasil ou código repetido
    são ignoradas com o motivo na mensagem.
  - [x] `/origens-asfalticas/` devolve tipo, código, empresa e coordenadas
    (filtro `kind`).
  - [x] Testes (14) com shapefiles gerados no teste: leitura, sugestões,
    UTF-8, arquivos recusados, reimportação sem duplicar, origem digitada,
    linhas ignoradas, desativação e o admin de ponta a ponta.
- [x] **budget-engine / eng-app:** os avisos de "nenhuma origem" citam a
  importação.
- [x] Conferido com o zip real no banco local: 17 refinarias importadas
  ("Refinaria Presidente Getúlio Vargas", Araucária/PR, -25,5651,
  -49,3687...); reimportar atualiza as 17 sem duplicar; a tela de
  materiais asfálticos do orçamento lista as 17 origens.
- [x] Sugestão dos km até a obra pelas coordenadas (feito em 12/2026):
  - budget-engine: `AsphaltBudgetConfig` guarda latitude e longitude da obra
    e o fator de sinuosidade (padrão 1,30; de 1,00 a 3,00). A API devolve,
    por origem com coordenadas, a distância em linha reta (haversine) e a
    sugestão = linha reta × fator. A sugestão não grava rota; sem as
    coordenadas da obra aparece um aviso pedindo-as.
  - manifold: `atualizar-materiais-asfalticos` aceita
    `destination_latitude`, `destination_longitude` e `route_factor`
    (sincronizado no deploy pelo R5).
  - eng-app: campos de latitude/longitude da obra (aceitam vírgula; colar
    "lat, lon" de um mapa na latitude preenche os dois) e do fator; coluna
    "Sugestão (km)" com "Usar" (põe na via pavimentada, PV) e o botão
    "Usar sugestão nas vazias". O usuário confere e grava as distâncias.
- [ ] Depois: distância pela malha viária (API VGeo do DNIT ou roteador) em
  vez da linha reta × fator.

### 19. Itens próprios: composição, material, equipamento e mão de obra fora do SICRO — Difícil

Pedido em 18/12/2026: criar composição, material, equipamento e mão de obra
com código que não existe no SICRO.

**Como está hoje.** Tudo o que o orçamento calcula vem do SICRO, no
pricebook-engine:

- A busca de composição do serviço (`buscar-itens`) só traz composições do
  SICRO.
- O 13.1 (valores de insumo) só aceita um código que o SICRO tem: "Material
  X não encontrado no SICRO de UF em data".
- O 13.2 (estrutura do orçamento) só copia uma composição que o SICRO tem:
  "Composição X não encontrada no SICRO em data".
- No composition-engine, o valor do orçamento só *substitui* um valor do
  SICRO, porque unidade, grupo e classificação continuam vindo do SICRO.
  Sem valor no SICRO, o cálculo para em "No monetary values found for
  input". A estrutura do orçamento também só substitui uma composição de
  mesmo código.

**Decisões.** As decisões 1, 2 e 3 foram confirmadas pelo usuário em
18/12/2026.

1. **Onde ficam:** no banco do budget-engine, no domínio de quem criou.
   Cada item criado fica restrito ao domínio do usuário ou da equipe e pode
   ser usado nos projetos desse domínio e nos orçamentos desses projetos.
   - Projeto pessoal (sem equipe): usa os itens do dono.
   - Projeto de equipe: usa os itens da equipe.
   - A regra de acesso é a mesma dos projetos (R2.3).
   - Nada vai para o pricebook, que continua sendo a base de referência
     pública.
2. **Código:** o sistema sugere o próximo de cada tipo: `PC-0001`
   (composição), `PM-0001` (material), `PE-0001` (equipamento) e `PO-0001`
   (mão de obra). O usuário pode trocar, com até 20 caracteres. O código é
   recusado quando:
   - segue o padrão do SICRO: `\d{7}`, `[EA]\d{4}`, `P\d{4}` ou `M\d{4}`;
   - já existe no pricebook, em qualquer UF ou data-base;
   - repete outro item próprio do mesmo domínio.

   Assim uma tabela nova do SICRO nunca colide com um item próprio.
3. **Preço: é do projeto.** O cadastro do item (código, descrição, unidade,
   tipo) é do domínio; o **preço é informado em cada projeto**.
   - O preço tem uma data de referência e um índice de reajuste (IGP-DI por
     padrão), como na cotação (UC 8).
   - Cada orçamento do projeto leva o preço até a sua própria data-base.
   - O mesmo item pode ter preços diferentes em projetos diferentes, e não
     há preço por UF.
   - Item usado num orçamento cujo projeto não tem preço dele: o cálculo
     avisa "sem preço no projeto" e não inventa valor.
   - Num orçamento, o valor ainda pode ser trocado pelo 13.1.

   O que cada tipo de item guarda:

   | Item | No cadastro (domínio) | No preço (projeto) |
   |---|---|---|
   | Material | unidade, massa unitária opcional (t por unidade, para os transportes do UC 10 e a mobilização) | preço por unidade |
   | Equipamento | — | custo horário produtivo e improdutivo (R$/h), como as classificações PR e IM do SICRO |
   | Mão de obra | — | custo horário com encargos (R$/h) |
   | Todos | descrição, ativo ou inativo | data, índice, fonte ou justificativa (cotação, SINAPI, nota fiscal…) |
4. **Composição própria.** O cabeçalho tem descrição, unidade, produção da
   equipe, FIC e grupo. Os itens podem ser do SICRO ou próprios:
   equipamentos (quantidade e utilização produtiva), mão de obra,
   materiais, atividades auxiliares (do SICRO ou próprias), tempos fixos e
   transportes.
   - Usa o mesmo editor do 13.2.
   - Recusa ciclo: uma auxiliar própria não pode conter, direta ou
     indiretamente, a composição que a usa.
5. **Cálculo.** O budget-engine manda ao composition-engine, no corpo que
   já existe (`input_values` e `compositions`):
   - as composições próprias;
   - os insumos próprios completos, com valor, unidade, grupo,
     classificação e descrição, marcados como próprios.

   O composition-engine passa a aceitar um insumo ou uma composição sem
   SICRO quando o dado vem completo, e marca a origem "Próprio" no
   analítico.
6. **Uso no orçamento.**
   - A busca de composição do serviço junta as do SICRO com as próprias,
     com um filtro "Próprias".
   - O editor de estrutura (13.2) acha os insumos próprios na busca de
     insumos.
   - Uma composição do SICRO copiada no 13.2 também pode receber insumos
     próprios.
7. **Finalização (13.3).** Ao finalizar, os itens próprios usados são
   copiados para o orçamento. Mudar o banco próprio depois não altera o
   orçamento finalizado, e reabrir apaga a cópia, como já acontece com o
   SICRO.
8. **Relatórios.** Analítico, ABC de composições e de insumos, cronograma,
   PATO e transportes tratam o item próprio como qualquer outro, com a
   fonte "Próprio" e a justificativa à mostra.
9. **Permissões.** Operações novas no manifold: listar, criar, atualizar e
   excluir itens próprios.
   - O Orçamentista grava; o Revisor só consulta.
   - Não se exclui um item usado em algum orçamento ou composição; ele é
     inativado.

**Passos.**

- [x] **Passo 1: insumos próprios (MA, MO, EQ)** — feito em 18/12/2026.
  - [x] budget-engine (app `own_items`): `OwnItem` por domínio (dono ou
    equipe, código único no domínio) e `OwnItemPrice` por projeto (data,
    série de reajuste, valor; produtivo e improdutivo no equipamento). API
    `/own-items` (lista, cria, sugere código, altera, exclui) e
    `/projects/{id}/own-item-prices`. O código é recusado se seguir o
    padrão do SICRO (`\d{7}`, `E0000`, `A0000`, `P0000`, `M0000`), se existir
    no pricebook (`buscar-itens`) ou se repetir outro item do domínio. Item
    em uso (com preço ou em estrutura) não troca de código nem é excluído:
    é inativado. O preço é reajustado da data dele até a data-base do
    orçamento (IGP-DI se nenhuma série for escolhida); um valor do 13.1 no
    mesmo código prevalece. Item usado sem preço, ou sem índice para
    reajustar, vira aviso no cálculo (`OWN_ITEM_PRICE`), nunca valor
    inventado.
  - [x] composition-engine: o valor de insumo marcado `own` traz grupo e
    unidade e não passa pelo pricebook.
  - [x] Uso no 13.2: ao incluir um item, o código sugere os itens próprios
    do projeto e preenche grupo, descrição e unidade (selo "Próprio"). O
    13.1 também aceita o código de um item próprio.
  - [x] manifold: 9 operações (`listar-itens-proprios` …
    `excluir-preco-item-proprio`) e `buscar-itens` nas chamadas do
    budget-engine.
  - [x] eng-app: tela "Itens próprios" em Cadastros e referências (abas
    Materiais, Equipamentos e Mão de obra, domínio pessoal ou de equipe,
    código sugerido) e "Preços dos itens próprios" no menu do projeto.
  - [x] E2E (orçamento 1, data-base 01/2017): PE-0001 a R$ 150,00/60,00 e
    PM-0001 a R$ 80,00 em 07/2023 foram reajustados pelo IGP-DI para
    91,04/36,42 e 48,56; o PE-0001 entrou na estrutura da 1416201 e na
    curva ABC de insumos (R$ 1,29, classe A dos equipamentos).
- [x] **Passo 2: composições próprias** — feito em 18/12/2026.
  - [x] budget-engine: `OwnItem` do tipo `CO` (código PC-0001) com produção
    da equipe, FIC e grupo; itens em `OwnCompositionItem` (EQ com
    utilização, MO, MA, AX, TF e transportes), do SICRO ou próprios. API
    `/own-items/{id}/structure` (GET/PUT). Recusa item próprio no grupo
    errado, a composição como auxiliar dela mesma e ciclos de auxiliares
    ("Ciclo de auxiliares: PC-0002 → PC-0001 → PC-0002."). Composição
    própria não tem preço por projeto: o custo sai da estrutura.
  - [x] Cálculo: a estrutura própria vai ao composition-engine com
    data-base `*` (vale em todas as datas do orçamento), como raiz ou como
    auxiliar, junto com as auxiliares próprias alcançáveis. Composição sem
    produção, ou insumo próprio sem preço dentro dela, vira aviso. Os
    transportes da composição própria ainda não entram no custo (aviso
    `OWN_COMPOSITION_TRANSPORTS`).
  - [x] composition-engine: sem mudança; a estrutura enviada no cálculo já
    substitui a do pricebook.
  - [x] manifold: `consultar-estrutura-composicao-propria` e
    `gravar-estrutura-composicao-propria`.
  - [x] eng-app: aba "Composições" em "Itens próprios" com o link
    "Estrutura" (editor no estilo do 13.2, grupo sugerido pelo código);
    no serviço do orçamento, as próprias aparecem primeiro na busca (selo
    "Própria", filtro "Só próprias") e entram sem prévia; o detalhe da
    composição mostra cabeçalho e árvore da própria, com o selo "Próprio"
    nos itens.
  - [x] E2E (orçamento 1, serviço S1): PC-0001 (produção 20, FIC 0,01; PE-0001
    1 h com utilização 0,8, P9825 2 h e 0,1 m³ da auxiliar PC-0002) custou
    R$ 11,72/m², total R$ 187,52; a PC-0002 (PM-0001 1,1 m³ e P9825 1 h,
    produção 8) custou R$ 55,98/m³. A curva ABC trouxe PM-0001, P9825 e
    PE-0001.
- [x] **Passo 3: o resto do orçamento** — feito em 18/12/2026.
  - [x] Finalização: a composição própria usada é copiada do cadastro
    (source FINALIZATION, em cada data-base em que aparece, com as
    auxiliares do SICRO dentro dela) e o insumo próprio entra nas cópias de
    valor com o preço do projeto já reajustado (justificativa "Cópia do item
    próprio na finalização do orçamento."). Deixa de sair como "sem
    estrutura". Mudar o cadastro depois não muda o finalizado; reabrir apaga
    as cópias. A estrutura da data-base vence a própria "*" do mesmo código.
  - [x] Transportes: composition-engine aceita `POST
    /compositions/{code}/transports` com as estruturas no corpo; manifold
    `fatores-transporte-composicao-orcamento`; o budget-engine usa o POST
    sempre que houver estruturas na data-base, com cache por versão delas.
    Vale também para a estrutura alterada no 13.2, que antes era ignorada
    nos fatores. Sai o aviso `OWN_COMPOSITION_TRANSPORTS`.
  - [x] Editores (composição própria e 13.2): coluna "Utilização /
    transportado"; a linha de transporte exige o item transportado e o 13.2
    deixou de perdê-lo ao gravar. Código de 7 dígitos em linha de transporte
    ou tempo fixo mantém o grupo. Na composição própria, a massa por unidade
    do material próprio sugere a quantidade (quantidade × massa, em t).
  - [x] ABC, cronograma, PATO e mobilização já usavam a valorização com as
    estruturas do orçamento: entram sem mudança.
  - [x] E2E (orçamento 1, modo de transporte embutido): PV 5914479 com
    PM-0001 em PC-0002 (sugerido 1,65 t = 1,1 m³ × 1,5 t/m³); fator na
    PC-0001 0,165 t/m², 100 km a R$ 0,42/tkm = R$ 6,93/m²; PC-0001 passou de
    R$ 11,72 para R$ 18,65/m². Finalizado: total antes e depois R$ 1.441,16,
    nenhuma estrutura faltando, PC-0001/PC-0002 e PE-0001/PM-0001 copiados;
    com a produção da PC-0002 mudada no cadastro, o finalizado continuou em
    R$ 1.441,16.
  - Limite conhecido: o composition-engine aceita até 200 estruturas por
    chamada (vale para qualquer orçamento finalizado grande, não só para os
    itens próprios).

**Fora deste caso de uso** (depois, se quiser):
- importar itens próprios de planilha;
- copiar um item do SICRO como ponto de partida de um item próprio;
- compartilhar o banco próprio entre equipes ou passar um item do usuário
  para a equipe;
- usar outra base de referência (SINAPI) como fonte.

### 20. Cotações: insumo novo no lugar do item do SICRO (18/12/2026) ✅

Pedido: "'Cotações de materiais' vamos corrigir para 'Cotações' e faremos uma
aba para Equipamentos, outra para Materiais, outra para Mão de Obra, outra
para Atividades auxiliares", cada uma com botão para criar o insumo novo que
substitui o item do SICRO indicado. Decisões: a troca vale em **todo o
orçamento, inclusive dentro das atividades auxiliares**; a auxiliar
substituída entra com **preço unitário fechado**; cotações e insumos vão
para o menu do orçamento.

- **budget-engine**: `BudgetInputSubstitution` (EQ, MA, MO, AX) e API
  `budgets/<id>/input-substitutions`, `input-substitutions/<id>`.
  Equipamento (horas produtiva e improdutiva), material e mão de obra viram
  valores de insumo do item do SICRO com o código e a descrição do novo;
  a auxiliar vira estrutura de preço fechado (o novo como material, quantidade
  1, produção 1) em qualquer data-base, por cima de estruturas gravadas ou
  copiadas na finalização. O mesmo item não pode ter, ao mesmo tempo, valor
  em Valores de insumo ou estrutura própria (409 nos dois sentidos). Código
  gerado (CT-EQ-001…) quando vazio.
- **composition-engine**: a linha do cálculo mostra o código e a descrição do
  insumo novo.
- **manifold**: listar/criar/atualizar/excluir-substituicao-insumo (Revisor
  consulta; Orçamentista grava).
- **eng-app**: tela **Cotações** (`/orcamentos/:id/cotacoes`, `?aba=`) com as
  quatro abas. Em equipamentos, materiais e mão de obra, a lista **Insumos do
  orçamento** (da curva ABC de insumos) tem **Substituir** em cada linha. A
  aba Materiais leva à pesquisa de preços de fornecedores
  (`/cotacao-materiais?orcamento=`, agora "Pesquisa de preços de materiais").
- **Menu**: "Cotações" no orçamento no lugar de "Cotações do orçamento"; o
  grupo geral perdeu "Materiais (SICRO)" e "Cotações de materiais" (rotas
  mantidas; o Cotador continua entrando em `/cotacao-materiais`). "Preços
  dos itens próprios" fica: os itens próprios seguem necessários para as
  composições próprias (UC-19).
- **Materiais asfálticos** (18/12/2026): a tela do orçamento tem
  "Substituir o material do SICRO pelo preço calculado". A substituição
  (`source=ASPHALT`, aba Materiais de Cotações) usa o preço da ANP reajustado
  até a data-base com ICMS por dentro, **sem BDI e sem frete** (a composição
  aplica o BDI dela e tem o transporte do material), da origem adotada ou,
  sem distância, da de menor ANP + ICMS. É **recalculado a cada cálculo**;
  sem preço, o item fica com o SICRO e o cálculo avisa.
- **Composição de transporte dos asfálticos** (18/12/2026): na mesma tela,
  "Criar composições" monta duas composições próprias (UC-19) no domínio do
  projeto: a auxiliar **Transporte de &lt;material&gt;** (t, produção 1), com uma
  linha AX por via com a composição de transporte do SICRO (R$/t·km) e
  quantidade = km da origem adotada (sem adotada, a de menor frete com rota),
  e a principal **Fornecimento e transporte de &lt;material&gt;** (o material do
  SICRO, 1 unidade, + a auxiliar). A principal entra num serviço do
  orçamento, existente ou novo, com o **fator e o BDI escolhidos pelo
  usuário**; na soma dos planos, o serviço novo vem sem quantidade (os planos
  dão a quantidade). Criar de novo atualiza a auxiliar com a origem e os km
  do momento e reaproveita a principal. O material vale o preço do SICRO ou,
  se substituído, o calculado (ANP + ICMS). API: `POST
  budgets/<id>/asphalt-materials/compositions` (operação
  `criar-composicoes-materiais-asfalticos`).
- **Aquisição e transporte dos asfálticos** (19/12/2026): a seção passou a
  criar duas composições **principais independentes** para o material que o
  usuário escolhe entre os da tela, com nome fixo: **Aquisição de
  &lt;descrição do material&gt;** (unidade do material, produção 1: o material
  do SICRO, 1 unidade, que vale o preço da substituição ANP + ICMS) e
  **Transporte de &lt;descrição do material&gt;** (t, produção 1: as linhas AX
  por via × km da origem adotada; o nome não leva mais a origem). Cada uma
  entra no seu serviço com o fator e o BDI próprios (permite o BDI
  diferenciado do material). O corpo da criação leva `kind`
  (`ACQUISITION` ou `TRANSPORT`). A principal "Fornecimento e transporte"
  não é mais criada; a de registros anteriores continua no orçamento e
  aparece na tela como "anterior" (migração `asphalt/0006`: auxiliary →
  transport, main → combined).
  - Migração `asphalt/0007` (19/12/2026): tira a antiga "Fornecimento e
    transporte" dos orçamentos não finalizados (a composição sai do serviço;
    o serviço, a quantidade e as medições ficam) e a apaga do cadastro quando
    ninguém mais a usa. Orçamento finalizado não muda. O log do deploy lista
    o que foi removido.

---

### 21. Relatórios do orçamento em planilha XLSX (19/12/2026) ✅

Pedido: um app no budget-engine que gere relatórios com as informações das
telas de cálculo, inclusive todas as composições usadas no projeto e as
atividades auxiliares delas. Primeiro em XLSX; o PDF fica para depois (a
coleta dos dados é a mesma, só muda o gerador).

**budget-engine — app `reports`**

- Modelo `BudgetReport`: seções pedidas, status (na fila, gerando, pronto,
  falhou), andamento ("Composições: 12 de 40"), avisos e o arquivo guardado.
  Ficam os 10 últimos por orçamento; um por vez.
- Geração em segundo plano (thread): o gateway corta em 120 s e um
  orçamento com muitas composições passa disso. Pedido parado há mais de
  30 min (serviço reiniciado) vira falha.
- `reports/collect.py`: calcula o orçamento como a tela (finalizado usa o
  resultado guardado), abre cada composição principal no composition-engine
  (`calcular-detalhe-composicao`, com os valores de insumo e as estruturas
  do orçamento) e desce pelas composições referenciadas (AX, TF e
  transportes) em largura: cada auxiliar sai uma vez, com as composições
  que a usam. Limite de 400 composições. As demais telas vêm das mesmas
  funções que respondem a elas. Seção que falha vira aviso; o resto sai.
- `reports/xlsx.py` (openpyxl): abas Resumo, Orçamento (serviços e
  composições com custo, BDI e preço), Composições (lista com link),
  Analíticas (marcha de cálculo de cada uma: equipamentos, mão de obra,
  FIC, FIT, materiais, auxiliares, tempos fixos, transportes; o código de
  cada auxiliar leva à marcha dela), BDI, ABC das composições, ABC dos
  insumos, Cronograma, Mobilização, Asfálticos, Transportes e FIT. Valores,
  não fórmulas: o arquivo mostra o que as telas mostram.
- Rotas: `POST/GET budgets/<id>/reports`, `GET/DELETE reports/<id>`,
  `GET reports/<id>/file` (arquivo em base64: o gateway só repassa JSON).
  Escopo de leitura em todas: o Revisor também gera.

**manifold**: operações `criar-relatorio-orcamento`,
`listar-relatorios-orcamento`, `consultar-relatorio`, `baixar-relatorio` e
`excluir-relatorio`; o budget-engine passa a chamar
`calcular-detalhe-composicao`. Depois do deploy, o `atualizar.sh` roda o
`sincronizar_integracoes`.

**eng-app**: tela "Relatórios (XLSX)" no menu do orçamento (Análises),
rota `orcamentos/:budgetId/relatorios`: escolhe as abas, gera, acompanha o
andamento a cada 3 s e baixa o arquivo.

### 22. Materiais asfálticos calculados pelos produtos da ANP (23/12/2026) ✅

Pedido: o cálculo da tela de materiais asfálticos deixa de partir dos
materiais do SICRO e passa a usar a descrição da ANP; o vínculo material
asfáltico do SICRO → produto da ANP é feito pelo usuário, gravado num app
`anp` do budget-engine e ligado ao orçamento.

**budget-engine — app `anp`**: modelo `BudgetAnpMaterial` (tabela
`anp_budget_materials`): por orçamento, código, descrição e unidade do
material do SICRO e id e nome do produto da ANP (pricebook-engine). Rota
`GET/PUT budgets/<id>/anp-materials`: lista os materiais asfálticos do SICRO
do pricebook-engine com o vínculo do orçamento e a sugestão do
pricebook-engine (a tabela material SICRO ↔ produto ANP de lá só sugere;
não entra no cálculo); o PUT substitui os vínculos.

**app `asphalt`**: preço posto na obra por produto da ANP vinculado
(`products`), com o preço da ANP por produto (R$/kg × 1.000 = R$/t), o
reajuste, o ICMS, o BDI e o frete pelo transporte escolhido no orçamento
por via (massa de 1 t por t). A origem com lista de materiais fornece o
produto se um dos materiais do SICRO vinculados a ele está na lista. O
material do SICRO (`materials`) vale o preço do produto vinculado na
unidade dele (t ou kg); a substituição em Cotações e as composições
"Aquisição de" e "Transporte de" exigem o vínculo. Sem vínculo, a tela pede
o vínculo e o cálculo do orçamento usa o SICRO, com aviso.

**manifold**: `buscar-produtos-asfalticos-anp` e
`buscar-precos-asfalticos-anp` (pricebook-engine, chamadas pelo
budget-engine no lugar de `buscar-precos-asfalticos-sicro`),
`consultar-materiais-anp-orcamento` e `gravar-materiais-anp-orcamento`.

**eng-app**: seção "Vínculo SICRO → ANP" na tela (um produto da ANP por
material do SICRO, botão para usar a sugestão do pricebook-engine, gravar);
a tabela de preços passa a ser por produto da ANP; a substituição mostra o
produto vinculado.

### 23. Materiais asfálticos pela Portaria DNIT 1977/2017 (23/12/2026) ✅

Pedido: calcular o transporte e rever a aquisição dos materiais asfálticos
como manda a Portaria DNIT nº 1977/2017 (binômio "aquisição + transporte",
a opção mais vantajosa).

**Aquisição (art. 2º)**: preço da ANP (UF da origem; sem ela, a região) ×
reajuste pelo índice setorial do produto até a data-base (CAP, ADP ou
emulsão, IS DNIT 04/2012; a família sai do nome do produto da ANP: "emuls"
→ emulsão, "diluído"/CR/CM → ADP, o resto → CAP) ÷ (1 − ICMS − PIS − COFINS)
× fator do BDI diferenciado. PIS 1,65 % e COFINS 7,60 % por padrão,
editáveis no orçamento (a ANP publica sem eles desde a Res. ANP 35/2016).
Nas composições (substituição) entra a aquisição sem BDI.

**Transporte (art. 3º)**: equação tarifária de 07/2014, em R$/t: 26,939 +
0,253 × km pavimentada + 0,299 × km revestimento primário + 0,412 × km
leito natural (parcela fixa uma vez), × reajuste pelo índice de
Pavimentação de 07/2014 até a data-base (a série que cobre 07/2014), +
pedágio da rota (R$/t), ÷ (1 − ICMS) × fator do BDI. Ferrovia não tem
equação: km de ferrovia viram aviso. Sai a escolha das composições de
transporte do SICRO por via e a série única de reajuste (IGP-DI).

**Origens (arts. 4º e 5º)**: com o tipo cadastrado no pricebook, CAP e ADP
só de refinaria ou de capital; emulsões e asfaltos modificados (polímero,
borracha) só de distribuidora. Origem sem tipo serve para todos. Adotada:
a de menor preço posto na obra entre as que servem; aviso quando o estudo
tem menos de 3 origens com preço.

**Composição "Transporte de"**: um insumo próprio "Frete de <produto>
(Portaria DNIT 1977/2017)" (material, t, quantidade 1), cujo preço é o
transporte da origem adotada com ICMS e sem BDI, recalculado a cada
cálculo do orçamento (sem preço, vira aviso). Transportes criados antes
(composição do SICRO × km) mudam ao criar de novo.

**Descrição da ANP nas composições** (23/12/2026): ao criar, as
composições se chamam "Aquisição de <descrição da ANP>" e "Transporte de
<descrição da ANP>" (o produto da ANP vinculado ao material); na aquisição,
o material do SICRO vai descrito como "<descrição da ANP> (ANP) - SICRO
<código>"; o insumo do frete é "Frete de <descrição da ANP> (ANP) -
Portaria DNIT 1977/2017". Composições já criadas mudam ao criar de novo.

- [x] **budget-engine:** modelo (séries `index_cap_id`, `index_adp_id`, `index_emulsion_id`, `index_transport_id`, `pis_percent`, `cofins_percent`; pedágio `toll` na rota; `freight_item` na composição), cálculo, API, preço do frete no cálculo, relatório XLSX, testes.
- [x] **manifold-api:** campos novos em `atualizar-materiais-asfalticos`.
- [x] **eng-app:** séries por família e do transporte, PIS/COFINS, pedágio por origem, equação e detalhe do frete, transporte nas composições; specs.

## Fases de revisão (Volta 4)

Problemas encontrados na avaliação de 17/12/2026. Cada item diz onde está,
para conferir antes de corrigir.

### R1. Correções visíveis no eng-app — prioridade alta

Concluída em 17/12/2026. O sistema já está publicado; estes itens afetam quem usa hoje.

- [x] **Menu sem as páginas gerais.** O menu lateral só tem Projetos e
  Orçamentos (e Cotações para o Cotador). Materiais, BDI (cadastro),
  Ocorrências, FIT, **Equipes** (UC 14) e Materiais asfálticos só abrem pela
  URL (`layout/sidebar/sidebar.component.html`).
- [x] **Data-base errada no detalhe da composição.** "Data-base monetária
  do orçamento" mostra a data de referência da composição
  (`components/composition-panel/composition-panel.component.html`, linha
  66, usa `composition.referenceDate`). No orçamento de teste, com preços
  de 01/2017, a tela mostra jul/2023.
- [x] **Título do detalhe da composição sem descrição.** Aparece
  "0307731 - 0307731", embora o pricebook tenha a descrição.
- [x] **Chaves duplicadas no `track`.** O detalhe da composição avisa
  NG0955: `track fixedTime.code` e similares no `composition-panel` repetem
  o código quando o mesmo item aparece duas vezes. O Angular pode trocar
  linhas ao atualizar.
- [x] **Página "não encontrada".** Não há rota curinga: uma URL
  inexistente dá NG04002 no console e cai na tela inicial sem aviso.
- [x] **Casas decimais.** O catálogo de materiais mostra de 2 a 4 casas
  ("R$ 7,688" parece sete mil reais). Definir uma regra (4 casas em preço
  unitário do SICRO, 2 em totais) e aplicar em todas as telas. Hoje há 7
  formatadores de moeda diferentes.
- [x] **Datas em ISO.** A tela do orçamento mostra "2017-01-01" no
  cabeçalho e no card Data-base; usar mm/aaaa, como nas outras telas.
- [x] **Revisor vê botões de gravar.** BDI do orçamento, NER e Cotações não
  consultam `auth.can(...)`. O backend recusa a gravação, mas a tela
  deveria ficar só leitura, como já ficam o orçamento, os transportes e os
  asfálticos.
- [x] **Guard só confere o token.** O Cotador consegue abrir `/projetos`
  pela URL e recebe erros. Criar um guard por operação. Além disso, o 401
  manda para `/login` sem guardar a página para voltar depois.
- [x] **budget-engine:** nada a mudar; só conferir os dados que as telas
  acima pedem (descrição, data-base).
- [x] Testes de cada correção.

Como ficou:

- Menu com o grupo "Cadastros e referências" (Materiais, Cotações, BDI,
  NER, Ocorrências, Equipes, FIT), cada link só para quem tem a operação.
  O grupo abre fora de um projeto e fica recolhido dentro do orçamento.
- Detalhe da composição: data-base monetária vem do orçamento
  (`monetaryBaseDate`) e a de referência da composição aparece à parte; o
  título usa a descrição do pricebook. O NG0955 vinha do `track` da árvore
  de composições (`composition-tree-node`), não só do painel.
- Rota curinga com a página "Página não encontrada", que mantém a URL.
- `core/format/format.ts`: `formatMoney` (2 casas, custos e totais),
  `formatUnitPrice` (4 casas, preço de catálogo, cotação e frete) e
  `formatMonthYear` (mm/aaaa), usados nas telas de orçamento, projeto,
  materiais, cotação, cronograma e curva ABC.
- Guard por operação (`data.operation` nas rotas): sem permissão, volta à
  tela inicial do perfil. A página pedida fica guardada quando falta sessão
  ou chega um 401, e o login/2FA voltam para ela.
- Revisor só leitura em BDI do orçamento, NER, Cotações, cadastro de BDI,
  transportes e asfálticos (esses dois também não conferiam a permissão,
  só o status finalizado). `/bdi/:id` é o formulário de edição e passou a
  pedir `atualizar-bdi`.
- Testes: 205 no Karma (eram 183), lint e build sem avisos novos, e
  conferência no navegador com o admin e com o Revisor.

### R2. Segurança e plataforma — prioridade alta

Concluída em 17/12/2026.

- [x] **Python 3.10 fora do suporte** (fim em outubro de 2026). Ele está no
  CI dos quatro backends e nos Dockerfiles do pricebook, do budget e do
  manifold; o composition-engine já usa 3.12 no Docker, mas 3.10 no CI.
  Padronizar em 3.12 (ou 3.13). No budget-engine, `psycopg[binary]==3.2.1`
  não instala no 3.13: atualizar junto.
- [x] **Angular 18 fora do suporte** (o eng-app está no 18.2): atualizar
  para uma versão com suporte, uma versão maior por vez.
- [x] **manifold-api: sem limite de tentativas** em login, convite e
  "esqueci a senha". Cada login também envia um e-mail de 2FA. Limitar por
  IP e por e-mail (throttle do DRF ou bloqueio temporário).
- [x] **manifold-api: settings dos testes.** O `pytest` só passa com
  `DJANGO_SETTINGS_MODULE=config.settings.test`, que só o CI define. Com o
  settings de desenvolvimento, 27 testes do admin falham (manifest do
  whitenoise). Fixar o settings no `pyproject.toml`/`pytest.ini`.
- [x] **manifold-api: testes que usam a rede.** Os testes de gateway e de
  autenticação tentam conectar em `api.example.com`. Simular a resposta.
- [x] **budget-engine: código do projeto único no sistema todo** (pendente
  do UC 14). Um usuário descobre que outro já usa um código. Tornar único
  por dono ou equipe.
- [x] **budget-engine: teste de acesso em todas as rotas.**
  `security/access.py` confere o projeto pelos ids da URL; uma rota nova
  com outro id passaria sem checagem. Criar um teste que percorra todas as
  rotas com um usuário sem acesso e espere 404.
- [x] **pricebook-engine:** marcar os testes lentos dos parsers (a suíte
  leva quase 3 min) para o CI rodar em paralelo ou separado.

Como ficou:

- **Python 3.12** no CI, nos Dockerfiles e no `target-version` do ruff dos
  quatro backends; `psycopg[binary]` 3.2.13. As quatro suítes passaram
  em 3.12 antes da troca.
- **Angular 22.3** (a versão atual), de 18 → 19 → 20 → 21 → 22, com o
  `angular-eslint` junto, um commit por versão. As migrações automáticas
  passaram os templates antigos para `@if`/`@for` e marcaram as telas com
  `ChangeDetectionStrategy.Eager` (o padrão do 22 é `OnPush`), mantendo o
  comportamento. Os `track` por identidade que a migração criou viraram
  chaves estáveis (id, grupo ou índice). Todas as rotas passaram a
  carregar sob demanda: o bundle inicial caiu de 1,04 MB para 456 kB e
  saiu do aviso.
- **Limite de tentativas** no manifold-api (`apps/accounts/api/throttling.py`):
  login 60/hora por IP e 10/hora por e-mail; 2FA 60/hora por IP; pedido de
  nova senha 10/hora por IP e 3/hora por e-mail; convite e confirmação de
  nova senha 30/hora por IP. Acima disso, 429 com `Retry-After`, e o
  eng-app mostra "Muitas tentativas. Aguarde N minutos". Os contadores
  ficam no banco (vale para todos os workers) e o IP vem do último
  endereço do `X-Forwarded-For` atrás do Caddy/Railway. As taxas mudam por
  variável de ambiente (README do manifold).
- **Settings dos testes do manifold:** o `pyproject.toml` passa
  `--ds=config.settings.test`, que vale mais que um `DJANGO_SETTINGS_MODULE`
  exportado no shell (era a causa das 27 falhas); `manage.py test` também
  usa os settings de teste.
- **Testes sem rede no manifold:** o `conftest.py` reprova o teste que
  chamar um host de fora. Eram dois testes do gateway, que só passavam
  porque a chamada a `api.example.com` falhava; agora simulam a resposta.
- **Código do projeto** único por dono e, quando há equipe, na equipe
  (restrições no banco; mensagens "Você já tem um projeto com este código"
  e "A equipe já tem um projeto com este código").
- **Teste de acesso em todas as rotas** do budget-engine
  (`security/tests/test_all_routes_access.py`): toda rota com id precisa
  estar classificada (com dono ou cadastro compartilhado), e quem não vê o
  projeto recebe 404 em todos os métodos. Conferido desligando a checagem
  de acesso: o teste reprova.
- **Testes lentos do pricebook** marcados com `slow` (11 testes que leem os
  arquivos reais, ~110 s); o job de unitários cai para ~40 s e os lentos
  rodam num job em paralelo.
- Testes: pricebook 712, composition 302, budget 462, manifold 385, eng-app
  209 (Karma); lint e build limpos (os avisos que sobram são o SCSS do
  PATO e o Leaflet não ESM). No navegador, as 24 rotas abriram sem erro no
  Angular 22, e o Revisor continua só consultando.

### R3. Dívida técnica do eng-app

Antes do FIT e do PATO, que mexem nas mesmas telas.

- [x] Tirar os `console.log` de depuração de
  `pages/bdi/bdi-page/bdi-page.component.ts` (em `loadBdis()` e vizinhos).
- [x] Apagar o catálogo de demonstração
  (`services/demo-composition-catalog.ts`) e `ProjectService.getCompositions()`.
  As opções do formulário de composição são só as composições que já estão
  no orçamento (alternativa quando o catálogo SICRO não responde).
- [x] Dividir as telas grandes. O orçamento (1.880 linhas na avaliação,
  hoje 733) ganhou `composition-form/` (busca no SICRO, data-base de
  referência e cálculo da composição) e `edit-form/` (dados do orçamento).
  O BDI ganhou `quota-table/` (parcelas, totais por grupo e geral) e
  `result/` (BDI sobre PV, sobre CD e PV/CD).
- [x] Terminar a troca dos formatadores: `core/format/format.ts` ganhou
  `formatNumber` e `formatPercent`, e as telas e serviços (BDI, NER,
  transportes, cronograma, curvas ABC, cotação, materiais asfálticos)
  deixaram de montar `toLocaleString`/`Intl` próprios.
- [x] Testes que faltavam: `budget-api.service` (os 37 métodos, com
  método, operação, parâmetros e corpo, e um teste que reprova se um método
  novo ficar sem caso), login e 2FA. O eng-app passou de 209 para 276
  testes.
- [x] Bundle inicial acima do limite: todas as rotas carregam sob demanda
  desde a R2 (458 kB).
- [x] Diálogo do app (`core/dialog/`) no lugar dos 12 `confirm()` nativos;
  ações destrutivas com o botão em vermelho. Na R3 já não havia
  `<button>` sem `type`.
- [x] Padronizar nomes de arquivos: `materials-quotation-page.component.ts`,
  `bituminous-materials-page.component.ts` e a pasta `brush-cutting`.
- [x] Todas as telas em `OnPush`, sem `ChangeDetectionStrategy.Eager`, e a
  regra `prefer-on-push-component-change-detection` religada. As respostas
  assíncronas marcam a tela com o operador `refreshView`
  (`core/view/refresh-view.ts`); `confirmThen` recebe a view de quem chama.
  Nos testes, `detectOnPush` marca a view antes de `detectChanges`.
  Conferido no navegador: as 24 rotas carregam os dados, a busca de
  composição, o diálogo e o recálculo do BDI redesenham a tela.

### R4. Menu lateral (18/12/2026)

Revisão pedida depois do UC16: o menu repetia as composições, acendia dois
itens ao mesmo tempo e tinha botões que não faziam nada. Todos os itens
foram clicados a partir de 7 telas, como administrador e como revisor, e
no celular.

- [x] **Trocar de composição pelo menu não trocava a tela.** A tela lia
  os parâmetros uma vez só e o Angular a reaproveita quando só o
  parâmetro muda: o endereço ia para 0307731 e a tela seguia na 1416201.
  Agora a tela segue `paramMap`/`queryParamMap` e cancela as cargas da
  composição anterior.
- [x] **Composições repetidas.** A seção "Composição" no fim do menu (que
  repetia a composição aberta, só com o código, e não mudava o endereço)
  saiu. A estrutura de auxiliares e tempos fixos fica dentro da própria
  tela, à esquerda, e a escolha vai para o endereço (`?no=300.400`): o
  Voltar e o link direto funcionam. A mesma composição repetida entre
  irmãs vira `código~2` no caminho. O `CompositionNavigationService` foi
  apagado.
- [x] **Dois itens ativos.** A regra de item ativo passou a considerar o
  `?servico=` e o `?orcamento=`: a 1416201 do S1 não acende na do S2, e o
  NER/cotações gerais não acendem junto com os do orçamento.
- [x] **Nomes repetidos.** "BDI do orçamento" × "BDIs cadastrados", "NER
  do orçamento" × "Cálculo de NER", "Cotações do orçamento" × "Cotações de
  materiais", "Equipe do projeto" × "Equipes de usuários". "Serviços"
  virou "Serviços e composições"; o orçamento na lista do projeto só
  aparece destacado, sem disputar o item ativo.
- [x] **Estrutura.** Projetos e Orçamentos no topo; Projeto; Orçamento com
  a árvore de serviços e os grupos Preços, Logística, Análises e Revisão;
  "Cadastros e referências" no fim, recolhível, lembrando a escolha da
  pessoa e abrindo sozinho numa tela de cadastro.
- [x] **Permissões.** O FIT deixou de depender de "listar projetos"
  (cálculo só na tela, para todos); Equipes vale para todos, como no
  manifold (cada usuário vê as próprias).
- [x] **Código.** Itens declarados em `layout/sidebar/sidebar-menu.ts`
  (rótulo, link, operação, regra de item ativo); `app-nav-links` desenha
  as listas e `app-budget-nav` o orçamento. Tudo em signals (sem
  `AsyncPipe` nem contador de navegação), `track` por id, serviços
  abertos/fechados guardados no componente em vez de `[open]` ligado à
  URL. A tela de composição ganhou `h1`.
- [x] **Celular.** O menu fica visível na hora ao abrir e o foco vai para
  o primeiro link; ao fechar, some depois de deslizar.
- [x] As tabelas do painel de composição ganharam largura mínima (720 px)
  e rolam na horizontal em vez de encavalar os títulos das colunas.

### R5. "Endpoint técnico não encontrado" depois de atualizar a VPS (18/12/2026) ✅

Visto em `app.orcamentoinfra.com.br`: Valores de insumo, Estruturas de
composição e Planos de trabalho mostravam "Endpoint técnico não
encontrado".

**Causa.** É a resposta do manifold (`apps/integrations/api/views.py`)
quando o método + caminho não está na tabela de endpoints técnicos. As
operações novas (UC 12 e 13) chegavam no código, mas só entravam na tabela
com a sincronização das integrações, que o `deploy/vps/atualizar.sh` não
fazia.

- [x] **manifold-api:**
  - [x] Comando `python manage.py sincronizar_integracoes`: o mesmo
    processo do admin, **sem gerar token** (serviço sem credencial só é
    avisado). Usa os endereços gravados no admin; na primeira vez,
    `--manifold-url`. A execução fica registrada como as do admin.
  - [x] `atualizar.sh` roda o comando depois do `docker compose up`, com o
    domínio do `.env` e novas tentativas enquanto o manifold sobe.
    `docs/deploy-vps.md` deixa a sincronização pelo admin só para a
    instalação (tokens).
  - [x] Testes: cria os endpoints sem token, endereços gravados valem mais
    que o parâmetro, rodar de novo não duplica nem devolve permissão
    retirada, operação nova entra num banco existente já com os grupos.
- [x] **eng-app:** o 404 do gateway com esse texto vira "Esta função ainda
  não foi liberada no servidor. Peça ao administrador para sincronizar as
  integrações no manifold". Conferido apagando um endpoint local: a
  mensagem aparece e, depois do comando, a tela volta.

---

## Ordem sugerida

**Feitos:** 1, 2, 3, 5, 4, 6, 7, 8 (com o reajuste por índice), 10
(transportes), 8b (cotação posta na obra), 11 (materiais asfálticos), 14
(usuários e permissões), as revisões R1, R2 e R3, o 15 (ocorrências), o 16
(mobilização de equipamentos), a revisão R4 (menu lateral), o 9 (FIT, com
o segundo método pendente do usuário), o 12 (planos de trabalho) e os
13 inteiro (valores de insumo, estruturas de composição e finalização do
orçamento).

**Daqui em diante** (ordem definida em 17/12/2026):

```
15 → 16 → 9 → 12 → 13 (passos 1, 2 e 3)
```

1. ~~**15, Ocorrências:**~~ feito em 17/12/2026.
2. ~~**16, Mobilização de equipamentos:**~~ feito em 17/12/2026.
3. ~~**9, FIT:**~~ feito em 18/12/2026 (falta o segundo método, mais atual, que o usuário vai passar).
4. ~~**12, Planos de trabalho:**~~ feito em 18/12/2026.
5. **13, dados próprios do orçamento** (reescrito em 18/12/2026, no lugar
   de 13a e 13b): ~~passo 1, valores de insumo e adotar cotação~~ feito em
   18/12/2026; ~~passo 2, estrutura de composição do orçamento~~ feito em
   18/12/2026; ~~passo 3, finalização com cópia de tudo o que foi usado e do
   resultado~~ feito em 18/12/2026.
6. ~~**R5, sincronização no deploy:**~~ feito em 18/12/2026.
7. ~~**17, fornecedor e local na cotação:**~~ feito em 18/12/2026.
8. ~~**18, origens asfálticas por shapefile:**~~ feito em 18/12/2026.
9. **19, itens próprios fora do SICRO** (pedido em 18/12/2026): ~~passo 1
   (insumos próprios)~~, ~~passo 2 (composições próprias)~~ e ~~passo 3
   (finalização e transportes)~~ feitos em 18/12/2026. Decisões 1, 2 e 3 confirmadas em 18/12/2026,
   com o preço por projeto.

Ordem já cumprida: 1 → 2 → 3 → 5 → 4 → 6 → 7 → 8 → 10 → 8b → 11 → 14 → R1 → R2 → R3 → 15 → 16 → R4 → 9 → 12 → 13.1 → 13.2 → 13.3 → R5 → 17 → 18 → 19. O 5
(BDI) veio antes do 4 porque o preço com BDI é usado pelo cronograma, pelo
PATO e pelas curvas; os transportes (10) destravaram a cotação completa e
os materiais asfálticos.
