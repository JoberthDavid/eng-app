import {
  Injectable,
  inject
} from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable
} from 'rxjs';

import {
  integrationUrl
} from '../../api/api-url';

import {
  ApiAbcCompositions,
  ApiInputSubstitution,
  ApiInputSubstitutionChanges,
  ApiInputSubstitutionInput,
  ApiInputSubstitutions,
  ApiAbcInputs,
  ApiBudget,
  ApiBudgetCalculationData,
  ApiBudgetFinalization,
  ApiBudgetBdi,
  ApiBudgetCalculationRequest,
  ApiBudgetCalculationResponse,
  ApiBudgetComposition,
  ApiBudgetCompositionInput,
  ApiBudgetCompositionUpdate,
  ApiBudgetDetail,
  ApiBudgetInput,
  ApiBudgetNer,
  ApiBudgetSchedule,
  ApiBudgetScheduleInput,
  ApiBudgetService,
  ApiBudgetServiceInput,
  ApiAsphaltConfigInput,
  ApiAsphaltRouteInput,
  ApiBudgetAsphaltMaterials,
  ApiBudgetAnpMaterials,
  ApiAsphaltCompositionInput,
  ApiBudgetComment,
  ApiBudgetCommentInput,
  ApiBudgetInputValue,
  ApiOwnItem,
  ApiOwnItemInput,
  ApiOwnCompositionInput,
  ApiOwnCompositionStructure,
  ApiOwnItemPriceInput,
  ApiOwnItemWithPrice,
  ApiProjectOwnItemPrices,
  ApiCompositionStructure,
  ApiCompositionStructureUpdate,
  ApiCompositionStructures,
  ApiBudgetInputValueInput,
  ApiBudgetInputValues,
  ApiBudgetTransports,
  ApiCommentStatus,
  ApiCompositionTransport,
  ApiProject,
  ApiProjectInput,
  ApiTransportMode,
  ApiTransportRouteInput,
  ApiBudgetFit,
  ApiBudgetReport,
  ApiBudgetReports,
  ApiReportFile,
  ApiBudgetServiceGroup,
  ApiBudgetServiceGroupInput,
  ApiBudgetWorkPlans,
  ApiWorkPlanDetail,
  ApiWorkPlanInput,
  ApiWorkPlanMeasurementInput,
  ApiBudgetMobilization,
  ApiFitInput,
  ApiMobilizationInput
} from './budget-api.models';


const operationUrl = (operation: string): string =>
  integrationUrl('budget-engine', operation);


/*
 * ============================================================
 * PROJETOS E ORÇAMENTOS (UC-01)
 * ============================================================
 *
 * Chamadas às operações do budget-engine pelo gateway. Os ids
 * dos recursos vão como parâmetros: na query para GET e DELETE
 * e no corpo para POST e PATCH. O gateway os coloca no caminho.
 */
@Injectable({
  providedIn: 'root'
})
export class BudgetApiService {

  private readonly http = inject(HttpClient);


  // ==========================================================
  // PROJETOS
  // ==========================================================

  listProjects(): Observable<ApiProject[]> {
    return this.http.get<ApiProject[]>(
      operationUrl('listar-projetos')
    );
  }

  getProject(projectId: number): Observable<ApiProject> {
    return this.http.get<ApiProject>(
      operationUrl('consultar-projeto'),
      { params: new HttpParams().set('project_id', projectId) }
    );
  }

  createProject(input: ApiProjectInput): Observable<ApiProject> {
    return this.http.post<ApiProject>(
      operationUrl('criar-projeto'),
      input
    );
  }

  updateProject(
    projectId: number,
    input: Partial<ApiProjectInput>
  ): Observable<ApiProject> {
    return this.http.patch<ApiProject>(
      operationUrl('atualizar-projeto'),
      { project_id: projectId, ...input }
    );
  }

  /** O budget-engine recusa (409) projeto com orçamentos. */
  deleteProject(projectId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('excluir-projeto'),
      { params: new HttpParams().set('project_id', projectId) }
    );
  }


  // ==========================================================
  // ORÇAMENTOS
  // ==========================================================

  listBudgets(projectId: number): Observable<ApiBudget[]> {
    return this.http.get<ApiBudget[]>(
      operationUrl('listar-orcamentos'),
      { params: new HttpParams().set('project_id', projectId) }
    );
  }

  getBudget(budgetId: number): Observable<ApiBudgetDetail> {
    return this.http.get<ApiBudgetDetail>(
      operationUrl('consultar-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }

  createBudget(
    projectId: number,
    input: ApiBudgetInput
  ): Observable<ApiBudgetDetail> {
    return this.http.post<ApiBudgetDetail>(
      operationUrl('criar-orcamento'),
      { project_id: projectId, ...input }
    );
  }

  updateBudget(
    budgetId: number,
    input: ApiBudgetInput
  ): Observable<ApiBudgetDetail> {
    return this.http.patch<ApiBudgetDetail>(
      operationUrl('atualizar-orcamento'),
      { budget_id: budgetId, ...input }
    );
  }

  /** Só orçamento em rascunho pode ser excluído (senão, 409). */
  deleteBudget(budgetId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('excluir-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }


  // ==========================================================
  // SERVIÇOS E COMPOSIÇÕES DO ORÇAMENTO
  // ==========================================================

  createService(
    budgetId: number,
    input: ApiBudgetServiceInput
  ): Observable<ApiBudgetService> {
    return this.http.post<ApiBudgetService>(
      operationUrl('criar-servico'),
      { budget_id: budgetId, ...input }
    );
  }

  updateService(
    serviceId: number,
    input: Partial<ApiBudgetServiceInput>
  ): Observable<ApiBudgetService> {
    return this.http.patch<ApiBudgetService>(
      operationUrl('atualizar-servico'),
      { service_id: serviceId, ...input }
    );
  }

  /** Exclui o serviço e as suas composições. */
  deleteService(serviceId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('excluir-servico'),
      { params: new HttpParams().set('service_id', serviceId) }
    );
  }

  // ==========================================================
  // BDIS DO ORÇAMENTO
  // ==========================================================

  linkBdi(budgetId: number, bdiId: number): Observable<ApiBudgetBdi> {
    return this.http.post<ApiBudgetBdi>(
      operationUrl('vincular-bdi-orcamento'),
      { budget_id: budgetId, bdi_id: bdiId }
    );
  }

  unlinkBdi(budgetBdiId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('desvincular-bdi-orcamento'),
      { params: new HttpParams().set('budget_bdi_id', budgetBdiId) }
    );
  }


  addComposition(
    serviceId: number,
    input: ApiBudgetCompositionInput
  ): Observable<ApiBudgetComposition> {
    return this.http.post<ApiBudgetComposition>(
      operationUrl('adicionar-composicao'),
      { service_id: serviceId, ...input }
    );
  }

  updateComposition(
    compositionId: number,
    input: ApiBudgetCompositionUpdate
  ): Observable<ApiBudgetComposition> {
    return this.http.patch<ApiBudgetComposition>(
      operationUrl('atualizar-composicao-orcamento'),
      // composition_id no corpo é o código SICRO; o id da composição do
      // orçamento vai em budget_composition_id.
      { budget_composition_id: compositionId, ...input }
    );
  }

  removeComposition(compositionId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('remover-composicao'),
      { params: new HttpParams().set('budget_composition_id', compositionId) }
    );
  }


  // ==========================================================
  // NER DO ORÇAMENTO (UC4)
  // ==========================================================

  /** Vincula (ou troca) o cálculo de NER do orçamento. */
  linkNer(budgetId: number, calculationId: number): Observable<ApiBudgetNer> {
    return this.http.put<ApiBudgetNer>(
      operationUrl('vincular-ner-orcamento'),
      { budget_id: budgetId, calculation_id: calculationId }
    );
  }

  unlinkNer(budgetId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('desvincular-ner-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }


  // ==========================================================
  // CURVA ABC
  // ==========================================================

  abcCompositions(
    budgetId: number,
    limits: { a?: number; b?: number } = {}
  ): Observable<ApiAbcCompositions> {
    let params = new HttpParams().set('budget_id', budgetId);
    if (limits.a !== undefined) {
      params = params.set('a_limit', limits.a);
    }
    if (limits.b !== undefined) {
      params = params.set('b_limit', limits.b);
    }
    return this.http.get<ApiAbcCompositions>(
      operationUrl('curva-abc-composicoes'),
      { params }
    );
  }

  /** Os três grupos de insumos (MA, MO, EQ) de uma vez. */
  /** refresh: recalcula todas as composições, sem o cache do budget-engine. */
  abcInputs(budgetId: number, refresh = false): Observable<ApiAbcInputs> {
    let params = new HttpParams().set('budget_id', budgetId);

    if (refresh) {
      params = params.set('refresh', 'true');
    }

    return this.http.get<ApiAbcInputs>(operationUrl('curva-abc-insumos'), { params });
  }


  // ==========================================================
  // CRONOGRAMA FÍSICO-FINANCEIRO (UC6)
  // ==========================================================

  getSchedule(budgetId: number): Observable<ApiBudgetSchedule> {
    return this.http.get<ApiBudgetSchedule>(
      operationUrl('consultar-cronograma'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }

  /** Cria ou substitui o cronograma; devolve o cronograma recalculado. */
  saveSchedule(
    budgetId: number,
    input: ApiBudgetScheduleInput
  ): Observable<ApiBudgetSchedule> {
    return this.http.put<ApiBudgetSchedule>(
      operationUrl('atualizar-cronograma'),
      { budget_id: budgetId, ...input }
    );
  }

  deleteSchedule(budgetId: number): Observable<void> {
    return this.http.delete<void>(
      operationUrl('excluir-cronograma'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }


  // ==========================================================
  // TRANSPORTES (UC10)
  // ==========================================================

  getTransports(budgetId: number, refresh = false): Observable<ApiBudgetTransports> {
    let params = new HttpParams().set('budget_id', budgetId);
    if (refresh) {
      params = params.set('refresh', 'true');
    }
    return this.http.get<ApiBudgetTransports>(
      operationUrl('consultar-transportes-orcamento'),
      { params }
    );
  }

  updateTransportMode(budgetId: number, mode: ApiTransportMode): Observable<ApiBudgetTransports> {
    return this.http.patch<ApiBudgetTransports>(
      operationUrl('atualizar-modo-transporte'),
      { budget_id: budgetId, mode }
    );
  }

  // ==========================================================
  // MOBILIZAÇÃO DE EQUIPAMENTOS (UC16)
  // ==========================================================

  getMobilization(budgetId: number, refresh = false): Observable<ApiBudgetMobilization> {
    let params = new HttpParams().set('budget_id', budgetId);
    if (refresh) {
      params = params.set('refresh', 'true');
    }
    return this.http.get<ApiBudgetMobilization>(
      operationUrl('consultar-mobilizacao-orcamento'),
      { params }
    );
  }

  saveMobilization(budgetId: number, input: ApiMobilizationInput): Observable<ApiBudgetMobilization> {
    return this.http.put<ApiBudgetMobilization>(
      operationUrl('gravar-mobilizacao-orcamento'),
      { budget_id: budgetId, ...input }
    );
  }

  // ==========================================================
  // FIT (UC9)
  // ==========================================================

  getFit(budgetId: number): Observable<ApiBudgetFit> {
    return this.http.get<ApiBudgetFit>(operationUrl('consultar-fit-orcamento'), {
      params: new HttpParams().set('budget_id', budgetId),
    });
  }

  saveFit(budgetId: number, input: ApiFitInput): Observable<ApiBudgetFit> {
    return this.http.put<ApiBudgetFit>(operationUrl('gravar-fit-orcamento'), {
      budget_id: budgetId,
      ...input,
    });
  }

  // ==========================================================
  // GRUPOS DE SERVIÇOS E PLANOS DE TRABALHO (UC12)
  // ==========================================================

  createServiceGroup(budgetId: number, input: ApiBudgetServiceGroupInput): Observable<ApiBudgetServiceGroup> {
    return this.http.post<ApiBudgetServiceGroup>(operationUrl('criar-grupo-servicos'), {
      budget_id: budgetId,
      ...input,
    });
  }

  updateServiceGroup(groupId: number, input: ApiBudgetServiceGroupInput): Observable<ApiBudgetServiceGroup> {
    return this.http.patch<ApiBudgetServiceGroup>(operationUrl('atualizar-grupo-servicos'), {
      group_id: groupId,
      ...input,
    });
  }

  /** Os serviços do grupo ficam sem grupo. */
  deleteServiceGroup(groupId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-grupo-servicos'), {
      params: new HttpParams().set('group_id', groupId),
    });
  }

  listWorkPlans(budgetId: number): Observable<ApiBudgetWorkPlans> {
    return this.http.get<ApiBudgetWorkPlans>(operationUrl('listar-planos-trabalho'), {
      params: new HttpParams().set('budget_id', budgetId),
    });
  }

  createWorkPlan(budgetId: number, input: ApiWorkPlanInput): Observable<ApiWorkPlanDetail> {
    return this.http.post<ApiWorkPlanDetail>(operationUrl('criar-plano-trabalho'), {
      budget_id: budgetId,
      ...input,
    });
  }

  getWorkPlan(planId: number): Observable<ApiWorkPlanDetail> {
    return this.http.get<ApiWorkPlanDetail>(operationUrl('consultar-plano-trabalho'), {
      params: new HttpParams().set('plan_id', planId),
    });
  }

  updateWorkPlan(planId: number, input: ApiWorkPlanInput): Observable<ApiWorkPlanDetail> {
    return this.http.patch<ApiWorkPlanDetail>(operationUrl('atualizar-plano-trabalho'), {
      plan_id: planId,
      ...input,
    });
  }

  /** Responde a lista de planos do orçamento. */
  deleteWorkPlan(planId: number): Observable<ApiBudgetWorkPlans> {
    return this.http.delete<ApiBudgetWorkPlans>(operationUrl('excluir-plano-trabalho'), {
      params: new HttpParams().set('plan_id', planId),
    });
  }

  saveWorkPlanMeasurements(
    planId: number,
    services: ApiWorkPlanMeasurementInput[],
  ): Observable<ApiWorkPlanDetail> {
    return this.http.put<ApiWorkPlanDetail>(operationUrl('gravar-medicoes-plano-trabalho'), {
      plan_id: planId,
      services,
    });
  }

  /** Cálculo do orçamento com as quantidades do plano (mesma resposta de calcular-orcamento). */
  calculateWorkPlan(planId: number): Observable<ApiBudgetCalculationResponse> {
    return this.http.get<ApiBudgetCalculationResponse>(operationUrl('calcular-plano-trabalho'), {
      params: new HttpParams().set('plan_id', planId),
    });
  }

  getWorkPlanSchedule(planId: number): Observable<ApiBudgetSchedule> {
    return this.http.get<ApiBudgetSchedule>(operationUrl('consultar-cronograma-plano-trabalho'), {
      params: new HttpParams().set('plan_id', planId),
    });
  }

  saveWorkPlanSchedule(planId: number, input: ApiBudgetScheduleInput): Observable<ApiBudgetSchedule> {
    return this.http.put<ApiBudgetSchedule>(operationUrl('gravar-cronograma-plano-trabalho'), {
      plan_id: planId,
      ...input,
    });
  }

  deleteWorkPlanSchedule(planId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-cronograma-plano-trabalho'), {
      params: new HttpParams().set('plan_id', planId),
    });
  }

  saveTransportRoutes(
    budgetId: number,
    routes: ApiTransportRouteInput[]
  ): Observable<ApiBudgetTransports> {
    return this.http.put<ApiBudgetTransports>(
      operationUrl('gravar-rotas-transporte'),
      { budget_id: budgetId, routes }
    );
  }

  // ==========================================================
  // COMENTÁRIOS (revisor comenta; orçamentista aceita ou recusa)
  // ==========================================================

  listComments(budgetId: number | string): Observable<ApiBudgetComment[]> {
    return this.http.get<ApiBudgetComment[]>(
      operationUrl('listar-comentarios-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }

  createComment(budgetId: number | string, input: ApiBudgetCommentInput): Observable<ApiBudgetComment> {
    return this.http.post<ApiBudgetComment>(
      operationUrl('criar-comentario-orcamento'),
      { budget_id: Number(budgetId), ...input }
    );
  }

  resolveComment(
    budgetId: number | string,
    commentId: number,
    status: ApiCommentStatus,
    response?: string
  ): Observable<ApiBudgetComment> {
    return this.http.patch<ApiBudgetComment>(
      operationUrl('responder-comentario-orcamento'),
      {
        budget_id: Number(budgetId),
        comment_id: commentId,
        status,
        ...(response !== undefined ? { response } : {})
      }
    );
  }


  /** Transporte de uma composição do orçamento, linha a linha. */
  getCompositionTransport(
    budgetId: number | string,
    compositionId: string,
    options: { serviceId?: string | null; referenceBaseDate?: string | null } = {}
  ): Observable<ApiCompositionTransport> {
    let params = new HttpParams()
      .set('budget_id', budgetId)
      .set('composition_id', compositionId);
    if (options.serviceId) {
      params = params.set('service_id', options.serviceId);
    }
    if (options.referenceBaseDate) {
      params = params.set('reference_base_date', options.referenceBaseDate);
    }
    return this.http.get<ApiCompositionTransport>(
      operationUrl('detalhar-transporte-composicao'),
      { params }
    );
  }

  generateTransportServices(budgetId: number): Observable<ApiBudgetTransports> {
    return this.http.post<ApiBudgetTransports>(
      operationUrl('gerar-servicos-transporte'),
      { budget_id: budgetId }
    );
  }


  // ==========================================================
  // MATERIAIS ASFÁLTICOS (UC11)
  // ==========================================================

  getAsphaltMaterials(budgetId: number): Observable<ApiBudgetAsphaltMaterials> {
    return this.http.get<ApiBudgetAsphaltMaterials>(
      operationUrl('consultar-materiais-asfalticos'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }

  updateAsphaltConfig(
    budgetId: number,
    changes: ApiAsphaltConfigInput
  ): Observable<ApiBudgetAsphaltMaterials> {
    return this.http.patch<ApiBudgetAsphaltMaterials>(
      operationUrl('atualizar-materiais-asfalticos'),
      { budget_id: budgetId, ...changes }
    );
  }

  /** Auxiliar com o transporte calculado e principal (material + auxiliar) no serviço. */
  createAsphaltCompositions(
    budgetId: number,
    input: ApiAsphaltCompositionInput
  ): Observable<ApiBudgetAsphaltMaterials> {
    return this.http.post<ApiBudgetAsphaltMaterials>(
      operationUrl('criar-composicoes-materiais-asfalticos'),
      { budget_id: budgetId, ...input }
    );
  }

  /** Vínculo dos materiais asfálticos do SICRO com os produtos da ANP. */
  getAnpMaterials(budgetId: number): Observable<ApiBudgetAnpMaterials> {
    return this.http.get<ApiBudgetAnpMaterials>(
      operationUrl('consultar-materiais-anp-orcamento'),
      { params: new HttpParams().set('budget_id', budgetId) }
    );
  }

  saveAnpMaterials(
    budgetId: number,
    materials: { sicro_code: string; anp_product_id: number | null }[]
  ): Observable<ApiBudgetAnpMaterials> {
    return this.http.put<ApiBudgetAnpMaterials>(
      operationUrl('gravar-materiais-anp-orcamento'),
      { budget_id: budgetId, materials }
    );
  }

  saveAsphaltRoutes(
    budgetId: number,
    routes: ApiAsphaltRouteInput[]
  ): Observable<ApiBudgetAsphaltMaterials> {
    return this.http.put<ApiBudgetAsphaltMaterials>(
      operationUrl('gravar-rotas-materiais-asfalticos'),
      { budget_id: budgetId, routes }
    );
  }


  // ==========================================================
  // CÁLCULO
  // ==========================================================

  calculateBudget(
    request: ApiBudgetCalculationRequest
  ): Observable<ApiBudgetCalculationResponse> {
    return this.http.post<ApiBudgetCalculationResponse>(
      operationUrl('calcular-orcamento'),
      request
    );
  }

  /* 13, passo 1: valores de insumo do orçamento. */

  listInputValues(budgetId: number | string): Observable<ApiBudgetInputValues> {
    return this.http.get<ApiBudgetInputValues>(operationUrl('listar-valores-insumo'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  createInputValue(budgetId: number | string, input: ApiBudgetInputValueInput): Observable<ApiBudgetInputValue> {
    return this.http.post<ApiBudgetInputValue>(operationUrl('criar-valor-insumo'), {
      budget_id: Number(budgetId),
      ...input
    });
  }

  updateInputValue(
    inputValueId: number,
    changes: Partial<Pick<ApiBudgetInputValueInput, 'value' | 'description' | 'unit' | 'justification'>>
  ): Observable<ApiBudgetInputValue> {
    return this.http.patch<ApiBudgetInputValue>(operationUrl('atualizar-valor-insumo'), changes, {
      params: new HttpParams().set('input_value_id', inputValueId)
    });
  }

  deleteInputValue(inputValueId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-valor-insumo'), {
      params: new HttpParams().set('input_value_id', inputValueId)
    });
  }

  /** Cotações: insumos novos que substituem itens do SICRO no orçamento. */
  listInputSubstitutions(budgetId: number | string): Observable<ApiInputSubstitutions> {
    return this.http.get<ApiInputSubstitutions>(operationUrl('listar-substituicoes-insumo'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  createInputSubstitution(budgetId: number | string, input: ApiInputSubstitutionInput): Observable<ApiInputSubstitution> {
    return this.http.post<ApiInputSubstitution>(operationUrl('criar-substituicao-insumo'), {
      budget_id: Number(budgetId),
      ...input
    });
  }

  updateInputSubstitution(substitutionId: number, changes: ApiInputSubstitutionChanges): Observable<ApiInputSubstitution> {
    return this.http.patch<ApiInputSubstitution>(operationUrl('atualizar-substituicao-insumo'), changes, {
      params: new HttpParams().set('substitution_id', substitutionId)
    });
  }

  deleteInputSubstitution(substitutionId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-substituicao-insumo'), {
      params: new HttpParams().set('substitution_id', substitutionId)
    });
  }

  /** Adota a cotação da pesquisa de preços (preço reajustado até a data-base). */
  adoptQuotation(
    budgetId: number | string,
    budgetQuotationId: number,
    justification = ''
  ): Observable<ApiBudgetInputValue> {
    return this.http.post<ApiBudgetInputValue>(operationUrl('adotar-cotacao-valor-insumo'), {
      budget_id: Number(budgetId),
      budget_quotation_id: budgetQuotationId,
      ...(justification ? { justification } : {})
    });
  }

  /* UC-19: itens próprios e o preço deles no projeto. */

  listOwnItems(
    filters: { kind?: string; search?: string; active?: boolean; teamId?: number | 'none'; projectId?: number | string } = {}
  ): Observable<{ results: ApiOwnItem[] }> {
    let params = new HttpParams();
    if (filters.kind) params = params.set('kind', filters.kind);
    if (filters.search) params = params.set('search', filters.search);
    if (filters.active !== undefined) params = params.set('active', String(filters.active));
    if (filters.teamId !== undefined) params = params.set('team_id', filters.teamId);
    if (filters.projectId !== undefined) params = params.set('project_id', filters.projectId);
    return this.http.get<{ results: ApiOwnItem[] }>(operationUrl('listar-itens-proprios'), { params });
  }

  nextOwnItemCode(kind: string, teamId: number | null): Observable<{ kind: string; code: string }> {
    let params = new HttpParams().set('kind', kind);
    if (teamId !== null) params = params.set('team_id', teamId);
    return this.http.get<{ kind: string; code: string }>(operationUrl('sugerir-codigo-item-proprio'), { params });
  }

  createOwnItem(input: ApiOwnItemInput): Observable<ApiOwnItem> {
    return this.http.post<ApiOwnItem>(operationUrl('criar-item-proprio'), input);
  }

  updateOwnItem(itemId: number, changes: ApiOwnItemInput): Observable<ApiOwnItem> {
    return this.http.patch<ApiOwnItem>(operationUrl('atualizar-item-proprio'), changes, {
      params: new HttpParams().set('own_item_id', itemId)
    });
  }

  deleteOwnItem(itemId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-item-proprio'), {
      params: new HttpParams().set('own_item_id', itemId)
    });
  }

  getOwnCompositionStructure(itemId: number | string): Observable<ApiOwnCompositionStructure> {
    return this.http.get<ApiOwnCompositionStructure>(operationUrl('consultar-estrutura-composicao-propria'), {
      params: new HttpParams().set('own_item_id', itemId)
    });
  }

  saveOwnCompositionStructure(
    itemId: number | string,
    input: ApiOwnCompositionInput
  ): Observable<ApiOwnCompositionStructure> {
    return this.http.put<ApiOwnCompositionStructure>(operationUrl('gravar-estrutura-composicao-propria'), input, {
      params: new HttpParams().set('own_item_id', itemId)
    });
  }

  listProjectOwnItemPrices(projectId: number | string): Observable<ApiProjectOwnItemPrices> {
    return this.http.get<ApiProjectOwnItemPrices>(operationUrl('listar-precos-itens-proprios'), {
      params: new HttpParams().set('project_id', projectId)
    });
  }

  saveOwnItemPrice(
    projectId: number | string,
    itemId: number,
    input: ApiOwnItemPriceInput
  ): Observable<ApiOwnItemWithPrice> {
    return this.http.put<ApiOwnItemWithPrice>(operationUrl('gravar-preco-item-proprio'), input, {
      params: new HttpParams().set('project_id', projectId).set('own_item_id', itemId)
    });
  }

  deleteOwnItemPrice(projectId: number | string, itemId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-preco-item-proprio'), {
      params: new HttpParams().set('project_id', projectId).set('own_item_id', itemId)
    });
  }

  /* 13, passo 2: estruturas de composição do orçamento. */

  listCompositionStructures(budgetId: number | string): Observable<ApiCompositionStructures> {
    return this.http.get<ApiCompositionStructures>(operationUrl('listar-estruturas-composicao'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  /** Copia a composição do SICRO (na data-base da estrutura) para o orçamento. */
  copyCompositionStructure(
    budgetId: number | string,
    code: string,
    referenceBaseDate: string,
    justification = ''
  ): Observable<ApiCompositionStructure> {
    return this.http.post<ApiCompositionStructure>(operationUrl('copiar-estrutura-composicao'), {
      budget_id: Number(budgetId),
      code,
      reference_base_date: referenceBaseDate,
      ...(justification ? { justification } : {})
    });
  }

  getCompositionStructure(structureId: number): Observable<ApiCompositionStructure> {
    return this.http.get<ApiCompositionStructure>(operationUrl('consultar-estrutura-composicao'), {
      params: new HttpParams().set('structure_id', structureId)
    });
  }

  saveCompositionStructure(
    structureId: number,
    changes: ApiCompositionStructureUpdate
  ): Observable<ApiCompositionStructure> {
    return this.http.put<ApiCompositionStructure>(operationUrl('gravar-estrutura-composicao'), changes, {
      params: new HttpParams().set('structure_id', structureId)
    });
  }

  deleteCompositionStructure(structureId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-estrutura-composicao'), {
      params: new HttpParams().set('structure_id', structureId)
    });
  }

  /** 13, passo 3: resumo da finalização (null se não finalizado). */
  getFinalization(budgetId: number | string): Observable<ApiBudgetFinalization> {
    return this.http.get<ApiBudgetFinalization>(operationUrl('consultar-finalizacao-orcamento'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  /** Finaliza: copia o SICRO usado e guarda o resultado (só orçamento ativo). */
  finalizeBudget(budgetId: number | string): Observable<ApiBudgetFinalization> {
    return this.http.post<ApiBudgetFinalization>(operationUrl('finalizar-orcamento'), {
      budget_id: Number(budgetId)
    });
  }

  /** Reabre: apaga as cópias e o resultado guardado; volta a ativo. */
  reopenBudget(budgetId: number | string): Observable<ApiBudgetFinalization> {
    return this.http.delete<ApiBudgetFinalization>(operationUrl('reabrir-orcamento'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  /** Valores de insumo e estruturas do orçamento para o detalhe da composição. */
  getCalculationData(budgetId: number | string): Observable<ApiBudgetCalculationData> {
    return this.http.get<ApiBudgetCalculationData>(operationUrl('consultar-dados-calculo-orcamento'), {
      params: new HttpParams().set('budget_id', budgetId)
    });
  }

  // ==========================================================
  // RELATÓRIOS (planilha XLSX, gerada em segundo plano)
  // ==========================================================

  listReports(budgetId: number | string): Observable<ApiBudgetReports> {
    return this.http.get<ApiBudgetReports>(operationUrl('listar-relatorios-orcamento'), {
      params: new HttpParams().set('budget_id', budgetId),
    });
  }

  /** 202 com o relatório na fila; 409 se já há um sendo gerado. */
  createReport(budgetId: number | string, sections: string[]): Observable<ApiBudgetReport> {
    return this.http.post<ApiBudgetReport>(operationUrl('criar-relatorio-orcamento'), {
      budget_id: Number(budgetId),
      sections,
    });
  }

  getReport(reportId: number): Observable<ApiBudgetReport> {
    return this.http.get<ApiBudgetReport>(operationUrl('consultar-relatorio'), {
      params: new HttpParams().set('report_id', reportId),
    });
  }

  /** O arquivo vem em base64: o gateway só repassa JSON. */
  downloadReport(reportId: number): Observable<ApiReportFile> {
    return this.http.get<ApiReportFile>(operationUrl('baixar-relatorio'), {
      params: new HttpParams().set('report_id', reportId),
    });
  }

  deleteReport(reportId: number): Observable<void> {
    return this.http.delete<void>(operationUrl('excluir-relatorio'), {
      params: new HttpParams().set('report_id', reportId),
    });
  }
}
