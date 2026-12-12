import {
  Injectable,
  inject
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
  CompositionCatalogItem,
  CompositionItem,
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
  ApiBudgetInput
} from '../core/integrations/budget/budget-api.models';

import {
  NOT_CALCULATED,
  toBudget,
  toBudgetBdi,
  toComposition,
  toProject,
  toService
} from '../core/integrations/budget/budget-api.mapper';

import {
  DEMO_COMPOSITION_CATALOG
} from './demo-composition-catalog';


export interface NewProject {
  code: string;
  description: string;
}

export type NewBudget = Required<
  Pick<
    ApiBudgetInput,
    'source_file_uf' | 'methodology' | 'type_system' | 'monetary_base_date'
  >
> & Pick<ApiBudgetInput, 'description' | 'domains'>;

export interface NewService {
  code: string;
  description: string;
  unit: string;
  quantity: number;
}

export interface BudgetCalculationResult {
  calculated: boolean;
  /** Mensagens das issues do cálculo (vazio quando deu certo). */
  issues: string[];
}

export interface NewBudgetComposition {
  code: string;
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
    return this.api.createProject(input).pipe(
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
    return this.api.createService(Number(budgetId), {
      code: input.code,
      description: input.description,
      unit: input.unit,
      quantity: String(input.quantity)
    }).pipe(
      map(toService),
      tap(service => this.budgets.get(budgetId)?.services.push(service))
    );
  }

  /**
   * Grava a composição no serviço. Os dados de exibição
   * (descrição, custo unitário já calculado) completam o item
   * devolvido, já que o orçamento guarda só código, data e fator.
   */
  addCompositionToService(
    budgetId: string,
    service: ServiceItem,
    input: NewBudgetComposition,
    display: Partial<Pick<CompositionItem, 'description' | 'unitCost'>> = {}
  ): Observable<CompositionItem> {
    return this.api.addComposition(Number(service.id), {
      composition_id: input.code,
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

  /**
   * Catálogo de demonstração do formulário de composições.
   */
  getCompositions(): CompositionCatalogItem[] {
    return [...DEMO_COMPOSITION_CATALOG];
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

    return project;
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
        factor: String(composition.factor)
      }))
    }))
  };
}


function applyCalculation(
  budget: Budget,
  response: ApiBudgetCalculationResponse
): BudgetCalculationResult {
  const issues = response.issues.map(issue => issue.message);

  if (!response.budget) {
    budget.totalCost = NOT_CALCULATED;
    budget.services.forEach(service =>
      service.compositions.forEach(composition => {
        composition.unitCost = NOT_CALCULATED;
        composition.totalCost = NOT_CALCULATED;
      })
    );
    return { calculated: false, issues };
  }

  budget.totalCost = response.budget.total_cost;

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
      }
    });
  });

  return { calculated: true, issues };
}
