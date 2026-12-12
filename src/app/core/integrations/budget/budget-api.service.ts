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
  ApiBudget,
  ApiBudgetBdi,
  ApiBudgetCalculationRequest,
  ApiBudgetCalculationResponse,
  ApiBudgetComposition,
  ApiBudgetCompositionInput,
  ApiBudgetDetail,
  ApiBudgetInput,
  ApiBudgetService,
  ApiBudgetServiceInput,
  ApiProject,
  ApiProjectInput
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
}
