# Casos de uso pendentes — inventário e checklist

Levantamento feito em 12/12/2026 percorrendo as rotas do eng-app e, para
cada caso de uso, os cinco sistemas sempre na mesma ordem. Atualizado em
17/12/2026, depois do caso de uso 11.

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

Os casos de uso estão numerados **do mais fácil para o mais difícil**. Ao
implementar um, marque os itens e atualize a tabela de situação.

Legenda: ✅ pronto · 🟡 parcial · ❌ não existe · — não se aplica

---

## Volta 1: rotas do eng-app

| Rota | Tela | Origem dos dados hoje |
|---|---|---|
| `/login`, `/2fa` | Login e segundo fator | ✅ manifold-api |
| `/projetos`, `/projetos/:id` | Projetos e orçamentos do projeto | ✅ budget-engine (criar, listar, editar, excluir) |
| `/orcamentos`, `/orcamentos/:id` | Orçamento: serviços, composições, BDI, NER, status, custos | ✅ budget-engine, composition-engine, pricebook |
| `/orcamentos/:budgetId/composicoes/:code` | Detalhe da composição e filhas | ✅ composition-engine, pricebook |
| `/bdi`, `/bdi/:id` | Cadastro de BDI e método | ✅ budget-engine grava e calcula (UC 5) |
| `/ner` | Nível de esforço de roçada | ✅ budget-engine calcula e vincula ao orçamento; estações no pricebook (UC 4) |
| `/ocorrencias` | Mapa de fornecedores e locais | 🟡 budget-engine (só leitura; cadastro pelo admin) |
| `/materiais` | Catálogo de materiais | ✅ pricebook (UC 2) |
| `/orcamentos/:budgetId/curva-abc` | Curvas ABC de composições e de insumos (materiais, equipamentos, mão de obra) | ✅ budget-engine, composition-engine, pricebook (UC 3 e 7) |
| `/orcamentos/:budgetId/cronograma` | Cronograma físico-financeiro e curva S | ✅ budget-engine (UC 6) |
| `/cotacao-materiais` | Materiais cotados com reajuste por índice, comparação com o SICRO e preço posto na obra | ✅ budget-engine, pricebook, composition-engine (UC 8 e 8b) |
| `/fit` | Fator de Interferência do Tráfego | ❌ demonstração (dados provisórios na tela) |
| `/orcamentos/:budgetId/transportes` | Relatório auxiliar de transportes: rotas por serviço, momento e DMT, forma de orçar | ✅ budget-engine, composition-engine (UC 10) |
| `/transportes` | Mobilização de equipamentos e rotas antigas | ❌ demonstração (`TransportService`); os transportes de materiais estão na tela do orçamento |
| `/orcamentos/:budgetId/materiais-asfalticos` | Materiais asfálticos: preço posto na obra por origem e a adotada | ✅ budget-engine, pricebook, composition-engine (UC 11) |
| `/orcamentos/:budgetId/plano-anual` | Plano Anual de Trabalho e Orçamento (PATO) | ❌ demonstração (`AnnualWorkPlanBudgetService`) |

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
  - Não aceita FIT nem overrides.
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
- **manifold-api:**
  - 75 operações cadastradas pelo `configurar_ambiente_local.py`, entre elas
    o CRUD do orçamento, o BDI, o NER, as ocorrências, o cálculo do
    orçamento, as curvas ABC, o cronograma, as cotações, os índices de
    reajustamento, os transportes, os materiais asfálticos e as leituras
    do pricebook (inclusive preços da ANP e ICMS).
  - Não há operações para FIT ou PATO.
- **eng-app:**
  - Telas de projeto, orçamento, BDI, NER, materiais, curvas ABC,
    cronograma, cotação de materiais e transportes do orçamento ligadas
    às APIs.
  - FIT, PATO e a tela antiga `/transportes`
    (mobilização de equipamentos) ainda com dados de demonstração.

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
13 Overrides e snapshots (transversal)
```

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
| 9 | FIT — Fator de Interferência do Tráfego | Difícil | ❌ | ❌ | ❌ | ❌ | 🟡 |
| 10 | Transportes (DMT e momento de transporte) | Difícil | ✅ | ✅ | ✅ | ✅ | ✅ |
| 11 | Materiais asfálticos | Difícil | ✅ | — | ✅ | ✅ | ✅ |
| 12 | PATO — Plano Anual de Trabalho e Orçamento | Muito difícil | — | ❌ | ❌ | ❌ | 🟡 |
| 13 | Overrides e snapshots (cenário do usuário, reprodutibilidade) | Muito difícil | ❌ | ❌ | ❌ | ❌ | ❌ |
| 14 | Usuários: convite, senha, grupos, equipes e comentários de revisão | Médio/difícil | — | — | ✅ | ✅ | ✅ |

"🟡 no eng-app" quer dizer que a tela existe, mas com dados de demonstração.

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

### 9. FIT — Fator de Interferência do Tráfego — Difícil

- [ ] **pricebook-engine:**
  - [ ] Origem dos dados de tráfego, VMD por segmento SNV.
  - [ ] Origem dos perímetros urbanos.
  - [ ] Novas tabelas e carga, ou cadastro manual no budget-engine.
- [ ] **composition-engine:**
  - [ ] Aceitar o FIT no contexto do cálculo e aplicá-lo à produção das equipes, conforme o manual do SICRO.
  - [ ] Testes com casos do manual.
- [ ] **budget-engine:**
  - [ ] Trechos do orçamento (SNV, início, fim, VMD).
  - [ ] Cidades e perímetros.
  - [ ] Cálculo do FIT de cada trecho e do FIT ponderado.
  - [ ] Envio do FIT no `calcular-orcamento`.
  - [ ] Testes.
- [ ] **manifold-api:** operações do FIT e repasse do parâmetro no `calcular-composicao`.
- [ ] **eng-app:**
  - [ ] Trocar os dados provisórios da tela pela API.
  - [ ] Ligar o FIT ao orçamento.
  - [ ] Testes.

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
- [ ] Depois: origem e destino no mapa e distâncias pela API VGeo do DNIT; abrir o transporte na curva ABC de insumos; a tela antiga `/transportes` (mobilização de equipamentos) segue de demonstração.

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
  - [x] Preço ANP (R$/t, UF da origem ou a região dela, último mês até a data-base) × reajuste ÷ (1 − ICMS) × (1 + BDI); frete do 8b com o mesmo ICMS e BDI; posto na obra; adotada = menor entre as origens com km.
  - [x] `GET/PATCH budgets/:id/asphalt-materials`, `PUT .../routes`; testes.
- [x] **manifold-api:** `buscar-origens-asfalticas`, `buscar-materiais-asfalticos-sicro`, `buscar-precos-asfalticos-sicro`, `buscar-aliquotas-icms` (budget-engine) e `consultar-materiais-asfalticos`, `atualizar-materiais-asfalticos`, `gravar-rotas-materiais-asfalticos`.
- [x] **eng-app:** tela `orcamentos/:id/materiais-asfalticos` (botão no orçamento) com as colunas reais, km por origem, BDI e série, detalhe do frete e a adotada; testes.
- [ ] Depois: o preço adotado substituir o custo do material nas composições (depende do 13).

### 12. PATO — Plano Anual de Trabalho e Orçamento — Muito difícil

Depende de: 1, 4 (NER), 5 (BDI), 9 (FIT) e, de preferência, 6.

- [ ] **composition-engine:** produção ajustada por FIT, vinda do UC 9.
- [ ] **budget-engine:**
  - [ ] Modelo do plano:
    - [ ] Contrato e planos anuais.
    - [ ] Grupos e serviços.
    - [ ] Inventário (extensões, áreas).
    - [ ] Nível de esforço e unidade de esforço.
  - [ ] Cálculo das quantidades a partir de inventário × nível de esforço (o NER para roçada).
  - [ ] Geração ou atualização do orçamento.
  - [ ] Relatório.
  - [ ] Testes.
- [ ] **manifold-api:** operações do plano (consultar, salvar, calcular quantidades, atualizar orçamento, relatório).
- [ ] **eng-app:**
  - [ ] Trocar `AnnualWorkPlanBudgetService` (demonstração) pela API.
  - [ ] Ações "calcular quantidades", "atualizar orçamento" e "relatório".
  - [ ] Testes.

### 13. Overrides e snapshots — Muito difícil (transversal, sem rota própria)

Previsto na especificação conceitual (`budget-engine/composition_engine_especificacao_conceitual_v1.1.md`, seções 5, 6, 8 e 9). Hoje o adapter do budget-engine recusa overrides.

- [ ] **pricebook-engine:** snapshots imutáveis de composição, insumo e valor monetário, com deduplicação (seção 6).
- [ ] **composition-engine:**
  - [ ] Aplicar overrides de composição, insumo e valor monetário (seção 8).
  - [ ] Objeto efetivo (seção 9).
  - [ ] Resolver (seção 10).
- [ ] **budget-engine:**
  - [ ] Guardar os overrides do cenário do usuário.
  - [ ] Congelar snapshots ao finalizar o orçamento, para reprodutibilidade.
  - [ ] Enviar os overrides no cálculo.
- [ ] **manifold-api:** repassar os overrides no corpo das operações de cálculo.
- [ ] **eng-app:** editar quantidade, preço ou insumo da composição dentro do orçamento, mostrando o que difere do oficial.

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

Pendente: o código do projeto continua único no sistema todo.

---

## Ordem sugerida

1 → 2 → 3 → 5 → 4 → 6 → 7 → 8 → 10 → 8b → 11 → 9 → 12, com o 13 quando o
orçamento precisar de cenários próprios.

**Feitos:** 1, 2, 3, 5, 4, 6, 7, 8 (com o reajuste por índice), 10
(transportes), 8b (cotação posta na obra), 11 (materiais asfálticos) e 14
(usuários e permissões).
**Próximo:** 9 (FIT).

O 5 (BDI) veio antes do 4 porque o preço com BDI é usado pelo cronograma,
pelo PATO e pelas curvas. Os transportes (10) destravam a cotação completa
e os materiais asfálticos.
