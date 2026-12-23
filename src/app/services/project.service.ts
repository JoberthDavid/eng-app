import {
  Injectable,
  inject,
  signal
} from '@angular/core';

import {
  Observable,
  forkJoin,
  map,
  tap
} from 'rxjs';

import {
  Budget,
  BudgetBdi,
  BudgetNer,
  CompositionItem,
  ServiceGroup,
  ServiceItem
} from '../models/budget.model';

import {
  Project
} from '../models/project.model';

import {
  BudgetApiService
} from '../core/integrations/budget/budget-api.service';

import {
  ApiBudgetCalculationRequest,
  ApiBudgetCalculationResponse,
  ApiBudgetCompositionUpdate,
  ApiBudgetInput,
  ApiBudgetServiceInput,
  ApiProjectInput
} from '../core/integrations/budget/budget-api.models';

import {
  NOT_CALCULATED,
  toBudget,
  toBudgetBdi,
  toComposition,
  toProject,
  toService,
  toServiceGroup
} from '../core/integrations/budget/budget-api.mapper';



export interface NewProject {
  code: string;
  description: string;
  /** Só enviada quando definida (null tira a equipe). */
  teamId?: number | null;
}

function projectInput(input: NewProject): ApiProjectInput {
  const body: ApiProjectInput = { code: input.code, description: input.description };
  if (input.teamId !== undefined) {
    body.team_id = input.teamId;
  }
  return body;
}

export type NewBudget = Required<
  Pick<
    ApiBudgetInput,
    'source_file_uf' | 'methodology' | 'type_system' | 'monetary_base_date'
  >
> & Pick<ApiBudgetInput, 'description' | 'domains' | 'quantity_source'>;

export interface NewService {
  code: string;
  description: string;
  unit: string;
  quantity: number;
  /** Grupo (UC12): só enviado quando definido; null tira do grupo. */
  groupId?: string | null;
}

/** Ordem de exibição: posição, depois código. */
export function sortGroups(groups: ServiceGroup[]): ServiceGroup[] {
  return [...groups].sort((a, b) => a.position - b.position || a.code.localeCompare(b.code));
}

export interface NewServiceGroup {
  code: string;
  description: string;
  position?: number;
}

function serviceInput(input: NewService): ApiBudgetServiceInput {
  const body: ApiBudgetServiceInput = {
    code: input.code,
    description: input.description,
    unit: input.unit,
    quantity: String(input.quantity)
  };
  if (input.groupId !== undefined) {
    body.group_id = input.groupId ? Number(input.groupId) : null;
  }
  return body;
}

/** Campos editáveis de uma composição do orçamento. */
export interface BudgetCompositionChanges {
  factor?: number;
  /** null retira o BDI. */
  budgetBdiId?: string | null;
  fitApplies?: boolean;
}

export interface BudgetCalculationResult {
  calculated: boolean;
  /** Mensagens das issues que impediram o cálculo (CRITICAL). */
  issues: string[];
  /** Avisos que não impedem o cálculo (ex.: composição sem BDI). */
  warnings: string[];
}

export interface NewBudgetComposition {
  code: string;
  unit: string;
  /** AAAA-MM-DD */
  referenceDate: string;
  factor: number;
  /** Id do vínculo de BDI do orçamento (opcional). */
  budgetBdiId?: string | null;
}


/*
 * ============================================================
 * PROJETOS E ORÇAMENTOS
 * ============================================================
 *
 * Os dados vêm do budget-engine (UC-01). As telas chamam os
 * métodos load* para buscar e os métodos de criação para
 * gravar; o serviço guarda em cache o que já foi carregado,
 * para os getters síncronos (getById, getBudgetById, ...)
 * usados pela composição e pela curva ABC.
 */
@Injectable({
  providedIn: 'root'
})
export class ProjectService {

  private readonly api = inject(BudgetApiService);

  private readonly projects = new Map<string, Project>();

  private readonly budgets = new Map<string, Budget>();

  /**
   * Muda quando o cache troca um projeto ou orçamento inteiro (o menu
   * lateral relê). Alterações no lugar não precisam: os objetos são os mesmos.
   */
  readonly version = signal(0);

  /** Ao sair: o próximo usuário da aba não vê o cache do anterior. */
  clearCache(): void {
    this.projects.clear();
    this.budgets.clear();
    this.version.update(value => value + 1);
  }


  // ==========================================================
  // CARREGAMENTO
  // ==========================================================

  loadProjects(): Observable<Project[]> {
    return this.api.listProjects().pipe(
      map(items => items.map(item => this.cacheProject(toProject(item))))
    );
  }

  loadProject(projectId: string): Observable<Project> {
    const id = Number(projectId);

    return forkJoin({
      project: this.api.getProject(id),
      budgets: this.api.listBudgets(id)
    }).pipe(
      map(({ project, budgets }) =>
        this.cacheProject(
          toProject(
            project,
            budgets.map(budget => this.cacheBudget(toBudget(budget)))
          )
        )
      )
    );
  }

  loadBudget(budgetId: string): Observable<Budget> {
    return this.api.getBudget(Number(budgetId)).pipe(
      map(budget => this.cacheBudget(toBudget(budget)))
    );
  }

  /**
   * Calcula os custos do orçamento no budget-engine (calcular-orcamento)
   * e os escreve nas composições e no total do orçamento.
   *
   * O budget-engine não grava custos; por isso a tela recalcula ao abrir
   * e depois de cada inclusão. Cada composição usa a sua data-base de
   * referência (estrutura) e a data-base monetária do orçamento (preços).
   * Quando alguma composição falha, o budget-engine não devolve custos:
   * os valores ficam como '—' e as mensagens voltam para a tela.
   */
  calculateBudget(budget: Budget): Observable<BudgetCalculationResult> {
    return this.api.calculateBudget(toCalculationRequest(budget)).pipe(
      map(response => applyCalculation(budget, response))
    );
  }


  // ==========================================================
  // GRAVAÇÃO
  // ==========================================================

  createProject(input: NewProject): Observable<Project> {
    return this.api.createProject(projectInput(input)).pipe(
      map(project => this.cacheProject(toProject(project)))
    );
  }

  createBudget(
    projectId: string,
    input: NewBudget
  ): Observable<Budget> {
    return this.api.createBudget(Number(projectId), input).pipe(
      map(budget => this.cacheBudget(toBudget(budget))),
      tap(budget => {
        const project = this.projects.get(projectId);

        if (project) {
          project.budgets.push(budget);
          project.budgetCount = project.budgets.length;
        }
      })
    );
  }

  addServiceToBudget(
    budgetId: string,
    input: NewService
  ): Observable<ServiceItem> {
    return this.api.createService(Number(budgetId), serviceInput(input)).pipe(
      map(toService),
      tap(service => this.budgets.get(budgetId)?.services.push(service))
    );
  }

  /**
   * Grava a composição no serviço. Código, unidade, data-base de referência
   * e fator ficam persistidos no orçamento; descrição e custo unitário
   * completam os dados de exibição devolvidos à tela.
   */
  addCompositionToService(
    budgetId: string,
    service: ServiceItem,
    input: NewBudgetComposition,
    display: Partial<Pick<CompositionItem, 'description' | 'unitCost'>> = {}
  ): Observable<CompositionItem> {
    return this.api.addComposition(Number(service.id), {
      composition_id: input.code,
      unit: input.unit,
      reference_base_date: input.referenceDate,
      factor: String(input.factor),
      ...(input.budgetBdiId
        ? { budget_bdi_id: Number(input.budgetBdiId) }
        : {})
    }).pipe(
      map(composition => ({
        ...toComposition(composition, service.quantity),
        ...display
      })),
      tap(composition => {
        const cached = this.budgets
          .get(budgetId)
          ?.services.find(item => item.id === service.id);

        (cached ?? service).compositions.push(composition);

        this.countBdiUse(budgetId, composition.budgetBdiId, 1);
      })
    );
  }

  // ==========================================================
  // ALTERAÇÃO E EXCLUSÃO
  // ==========================================================
  //
  // O cache é alterado no lugar: as telas guardam referências
  // aos objetos (orçamento, serviço, composição) já carregados.

  updateProject(projectId: string, input: NewProject): Observable<Project> {
    return this.api.updateProject(Number(projectId), projectInput(input)).pipe(
      map(api => {
        const updated = toProject(api);
        const cached = this.projects.get(projectId);

        if (!cached) {
          return this.cacheProject(updated);
        }

        cached.code = updated.code;
        cached.description = updated.description;

        return cached;
      })
    );
  }

  /** O budget-engine recusa (409) projeto que ainda tem orçamentos. */
  deleteProject(projectId: string): Observable<void> {
    return this.api.deleteProject(Number(projectId)).pipe(
      tap(() => this.projects.delete(projectId))
    );
  }

  /**
   * Altera dados e status do orçamento. Com o orçamento ativo, a base
   * de preços (UF, data-base, metodologia, sistema) não muda (400);
   * finalizado, nada muda (409).
   */
  updateBudget(budgetId: string, input: ApiBudgetInput): Observable<Budget> {
    return this.api.updateBudget(Number(budgetId), input).pipe(
      map(api => {
        const updated = toBudget(api);

        for (const budget of this.cachedBudgets(budgetId)) {
          budget.description = updated.description;
          budget.sourceFileUf = updated.sourceFileUf;
          budget.monetaryBaseDate = updated.monetaryBaseDate;
          budget.methodology = updated.methodology;
          budget.typeSystem = updated.typeSystem;
          budget.status = updated.status;
          budget.quantitySource = updated.quantitySource;
          budget.domains = updated.domains;
          budget.highway = updated.highway;
          budget.SNV = updated.SNV;
        }

        return this.budgets.get(budgetId) ?? this.cacheBudget(updated);
      })
    );
  }

  /** Só orçamento em rascunho pode ser excluído (senão, 409). */
  deleteBudget(budgetId: string): Observable<void> {
    const projectId = this.budgets.get(budgetId)?.projectId;

    return this.api.deleteBudget(Number(budgetId)).pipe(
      tap(() => {
        this.budgets.delete(budgetId);
        this.version.update(value => value + 1);

        const project = projectId ? this.projects.get(projectId) : null;

        if (project) {
          // No lugar: as telas podem ter cópias rasas do projeto.
          const index = project.budgets.findIndex(item => item.id === budgetId);

          if (index >= 0) {
            project.budgets.splice(index, 1);
          }

          project.budgetCount = project.budgets.length;
        }
      })
    );
  }

  updateService(
    budgetId: string,
    service: ServiceItem,
    input: NewService
  ): Observable<ServiceItem> {
    return this.api.updateService(Number(service.id), serviceInput(input)).pipe(
      map(toService),
      map(updated => {
        const cached = this.findService(budgetId, service) ?? service;

        cached.code = updated.code;
        cached.description = updated.description;
        cached.unit = updated.unit;
        cached.quantity = updated.quantity;
        cached.groupId = updated.groupId;
        cached.compositions.forEach(composition => {
          composition.quantity = updated.quantity * composition.factor;
        });

        return cached;
      })
    );
  }

  // ==========================================================
  // GRUPOS DE SERVIÇOS (UC12) — usados pelo orçamento e pelo PATO
  // ==========================================================

  createServiceGroup(budgetId: string, input: NewServiceGroup): Observable<ServiceGroup> {
    return this.api.createServiceGroup(Number(budgetId), input).pipe(
      map(toServiceGroup),
      tap(group => {
        const budget = this.budgets.get(budgetId);
        if (budget) {
          budget.serviceGroups = sortGroups([...(budget.serviceGroups ?? []), group]);
        }
      })
    );
  }

  updateServiceGroup(budgetId: string, groupId: string, input: Partial<NewServiceGroup>): Observable<ServiceGroup> {
    return this.api.updateServiceGroup(Number(groupId), input).pipe(
      map(toServiceGroup),
      tap(group => {
        const budget = this.budgets.get(budgetId);
        if (budget) {
          budget.serviceGroups = sortGroups(
            (budget.serviceGroups ?? []).map(item => (item.id === group.id ? group : item))
          );
        }
      })
    );
  }

  /** Os serviços do grupo ficam sem grupo. */
  deleteServiceGroup(budgetId: string, groupId: string): Observable<void> {
    return this.api.deleteServiceGroup(Number(groupId)).pipe(
      tap(() => {
        const budget = this.budgets.get(budgetId);
        if (budget) {
          budget.serviceGroups = (budget.serviceGroups ?? []).filter(item => item.id !== groupId);
          budget.services.forEach(service => {
            if (service.groupId === groupId) {
              service.groupId = null;
            }
          });
        }
      })
    );
  }

  /** Exclui o serviço e as suas composições. */
  deleteService(budgetId: string, service: ServiceItem): Observable<void> {
    return this.api.deleteService(Number(service.id)).pipe(
      tap(() => {
        const budget = this.budgets.get(budgetId);

        if (!budget) {
          return;
        }

        service.compositions.forEach(composition =>
          this.countBdiUse(budgetId, composition.budgetBdiId, -1)
        );

        budget.services = budget.services.filter(
          item => item.id !== service.id
        );
      })
    );
  }

  updateComposition(
    budgetId: string,
    service: ServiceItem,
    composition: CompositionItem,
    changes: BudgetCompositionChanges
  ): Observable<CompositionItem> {
    const body: ApiBudgetCompositionUpdate = {};

    if (changes.factor !== undefined) {
      body.factor = String(changes.factor);
    }

    if (changes.budgetBdiId !== undefined) {
      body.budget_bdi_id =
        changes.budgetBdiId === null ? null : Number(changes.budgetBdiId);
    }

    if (changes.fitApplies !== undefined) {
      body.fit_applies = changes.fitApplies;
    }

    return this.api.updateComposition(Number(composition.id), body).pipe(
      map(api => {
        const updated = toComposition(api, service.quantity);

        if (updated.budgetBdiId !== composition.budgetBdiId) {
          this.countBdiUse(budgetId, composition.budgetBdiId, -1);
          this.countBdiUse(budgetId, updated.budgetBdiId, 1);
        }

        composition.factor = updated.factor;
        composition.quantity = updated.quantity;
        composition.budgetBdiId = updated.budgetBdiId;
        composition.fitApplies = updated.fitApplies;

        return composition;
      })
    );
  }

  removeComposition(
    budgetId: string,
    service: ServiceItem,
    composition: CompositionItem
  ): Observable<void> {
    return this.api.removeComposition(Number(composition.id)).pipe(
      tap(() => {
        const cached = this.findService(budgetId, service) ?? service;

        cached.compositions = cached.compositions.filter(
          item => item !== composition && item.id !== composition.id
        );

        this.countBdiUse(budgetId, composition.budgetBdiId, -1);
      })
    );
  }


  /** Vincula (ou troca) o cálculo de NER do orçamento. */
  linkNerToBudget(budgetId: string, calculationId: number): Observable<BudgetNer | null> {
    return this.api.linkNer(Number(budgetId), calculationId).pipe(
      map(response =>
        response.calculation
          ? {
            calculationId: response.calculation.id,
            ner: response.calculation.ner,
            locationName: response.calculation.location.name,
            calculation: response.calculation
          }
          : null
      ),
      tap(ner => {
        const budget = this.budgets.get(budgetId);

        if (budget) {
          budget.ner = ner;
        }
      })
    );
  }

  unlinkNerFromBudget(budgetId: string): Observable<void> {
    return this.api.unlinkNer(Number(budgetId)).pipe(
      tap(() => {
        const budget = this.budgets.get(budgetId);

        if (budget) {
          budget.ner = null;
        }
      })
    );
  }

  /** Vincula um BDI cadastrado ao orçamento. */
  linkBdiToBudget(budgetId: string, bdiId: number): Observable<BudgetBdi> {
    return this.api.linkBdi(Number(budgetId), bdiId).pipe(
      map(toBudgetBdi),
      tap(link => this.budgets.get(budgetId)?.bdis.push(link))
    );
  }

  /**
   * Desvincula o BDI. O budget-engine recusa (409) se alguma
   * composição do orçamento ainda o usa.
   */
  unlinkBdiFromBudget(budgetId: string, budgetBdiId: string): Observable<void> {
    return this.api.unlinkBdi(Number(budgetBdiId)).pipe(
      tap(() => {
        const budget = this.budgets.get(budgetId);

        if (budget) {
          budget.bdis = budget.bdis.filter(link => link.id !== budgetBdiId);
        }
      })
    );
  }


  // ==========================================================
  // LEITURA DO CACHE
  // ==========================================================

  getById(id: string): Project | null {
    return this.projects.get(id) ?? null;
  }

  getBudgetById(id: string): Budget | null {
    return this.budgets.get(id) ?? null;
  }

  getProjectByBudgetId(budgetId: string): Project | null {
    const budget = this.getBudgetById(budgetId);

    return budget ? this.getById(budget.projectId) : null;
  }

  getCompositionByBudget(
    budgetId: string,
    compositionCode: string
  ): CompositionItem | null {
    for (const service of this.getBudgetById(budgetId)?.services ?? []) {
      const composition = service.compositions.find(
        item => item.code === compositionCode
      );

      if (composition) {
        return composition;
      }
    }

    return null;
  }


  // ==========================================================
  // CACHE
  // ==========================================================

  private cacheProject(project: Project): Project {
    const cached = this.projects.get(project.id);

    // Uma listagem não traz os orçamentos: mantém os já carregados.
    if (cached && project.budgets.length === 0) {
      project.budgets = cached.budgets;
    }

    this.projects.set(project.id, project);
    this.version.update(value => value + 1);

    return project;
  }

  private findService(
    budgetId: string,
    service: ServiceItem
  ): ServiceItem | undefined {
    return this.budgets
      .get(budgetId)
      ?.services.find(item => item.id === service.id);
  }

  /** O orçamento no cache e a cópia na lista do projeto. */
  private cachedBudgets(budgetId: string): Budget[] {
    const budget = this.budgets.get(budgetId);
    const project = budget ? this.projects.get(budget.projectId) : null;
    const listed = project?.budgets.find(item => item.id === budgetId);

    return [budget, listed].filter(
      (item, index, all): item is Budget =>
        !!item && all.indexOf(item) === index
    );
  }

  private countBdiUse(
    budgetId: string,
    budgetBdiId: string | null | undefined,
    delta: number
  ): void {
    const link = this.budgets
      .get(budgetId)
      ?.bdis.find(item => item.id === budgetBdiId);

    if (link) {
      link.compositionCount += delta;
    }
  }

  private cacheBudget(budget: Budget): Budget {
    this.budgets.set(budget.id, budget);
    this.version.update(value => value + 1);

    return budget;
  }
}


function toCalculationRequest(budget: Budget): ApiBudgetCalculationRequest {
  return {
    budget_id: budget.id,
    project_id: budget.projectId,
    source_file_uf: budget.sourceFileUf,
    methodology: budget.methodology,
    type_system: budget.typeSystem,
    monetary_base_date: budget.monetaryBaseDate,
    services: budget.services.map(service => ({
      id: service.id ?? '',
      code: service.code,
      description: service.description,
      unit: service.unit,
      quantity: String(service.quantity),
      compositions: service.compositions.map(composition => ({
        composition_id: composition.code,
        reference_base_date: composition.referenceDate,
        factor: String(composition.factor),
        budget_bdi_id: composition.budgetBdiId ?? null
      }))
    }))
  };
}


function applyCalculation(
  budget: Budget,
  response: ApiBudgetCalculationResponse
): BudgetCalculationResult {
  const warnings = response.issues
    .filter(issue => issue.severity !== 'CRITICAL')
    .map(issue => issue.message);

  if (!response.budget) {
    budget.totalCost = NOT_CALCULATED;
    budget.totalPrice = NOT_CALCULATED;
    budget.totalBdi = NOT_CALCULATED;
    budget.services.forEach(service =>
      service.compositions.forEach(composition => {
        composition.unitCost = NOT_CALCULATED;
        composition.totalCost = NOT_CALCULATED;
        composition.unitPrice = NOT_CALCULATED;
        composition.totalPrice = NOT_CALCULATED;
        composition.bdiPercent = null;
      })
    );

    const critical = response.issues
      .filter(issue => issue.severity === 'CRITICAL')
      .map(issue => issue.message);

    return {
      calculated: false,
      issues: critical.length > 0 ? critical : warnings,
      warnings: []
    };
  }

  budget.totalCost = response.budget.total_cost;
  budget.totalPrice = response.budget.total_price ?? response.budget.total_cost;
  budget.totalBdi = response.budget.total_bdi ?? '0';

  // Sem issue CRITICAL, cada serviço volta com todas as composições,
  // na ordem do pedido.
  response.budget.services.forEach((calculated, index) => {
    const service =
      budget.services.find(item => item.id === calculated.id) ??
      budget.services[index];

    service?.compositions.forEach((composition, position) => {
      const result = calculated.compositions[position];

      if (result) {
        composition.unitCost = result.unit_cost;
        composition.totalCost = result.total_cost;
        composition.unitPrice = result.unit_price ?? result.unit_cost;
        composition.totalPrice = result.total_price ?? result.total_cost;
        composition.bdiPercent = result.bdi_percent ?? null;
      }
    });
  });

  return { calculated: true, issues: [], warnings };
}
