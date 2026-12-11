import {
  Budget,
  BudgetDomain,
  CompositionItem,
  ServiceItem
} from '../../../models/budget.model';

import {
  Project
} from '../../../models/project.model';

import {
  ApiBudget,
  ApiBudgetComposition,
  ApiBudgetDetail,
  ApiBudgetDomain,
  ApiBudgetService,
  ApiProject
} from './budget-api.models';


/*
 * ============================================================
 * CONVERSÃO API -> MODELOS DAS TELAS
 * ============================================================
 *
 * Nenhum custo é calculado aqui. Custos que só o cálculo do
 * orçamento fornece (UC-02) ficam como '—'.
 */

export const NOT_CALCULATED = '—';


export function toProject(
  api: ApiProject,
  budgets: Budget[] = []
): Project {
  return {
    id: String(api.id),
    code: api.code,
    description: api.description,
    budgetCount: api.budget_count,
    budgets
  };
}


export function toBudget(
  api: ApiBudget | ApiBudgetDetail
): Budget {
  const domains = api.domains.map(toDomain);

  const services =
    'services' in api
      ? api.services.map(toService)
      : [];

  return {
    id: String(api.id),
    projectId: String(api.project_id),
    description: api.description,
    sourceFileUf: api.source_file_uf,
    monetaryBaseDate: api.monetary_base_date,
    methodology: api.methodology,
    typeSystem: api.type_system,
    status: api.status,
    domains,
    highway: uniqueValues(domains.map(domain => domain.highway)).join(', '),
    SNV: uniqueValues(domains.map(domain => domain.snv)),
    totalCost: NOT_CALCULATED,
    services
  };
}


export function toService(api: ApiBudgetService): ServiceItem {
  const quantity = Number(api.quantity);

  return {
    id: String(api.id),
    code: api.code,
    description: api.description,
    unit: api.unit,
    quantity,
    compositions: api.compositions.map(
      composition => toComposition(composition, quantity)
    )
  };
}


export function toComposition(
  api: ApiBudgetComposition,
  serviceQuantity: number
): CompositionItem {
  const factor = Number(api.factor);

  return {
    id: String(api.id),
    code: api.composition_id,
    // A descrição vem do catálogo; o orçamento guarda só o código.
    description: api.composition_id,
    referenceDate: api.reference_base_date,
    referenceBaseDate: api.reference_base_date,
    factor,
    // Mesma regra da tela: quantidade do serviço × fator.
    quantity: serviceQuantity * factor,
    unitCost: NOT_CALCULATED,
    totalCost: NOT_CALCULATED,
    auxiliaryCompositions: [],
    fixedTimeCompositions: [],
    inputs: []
  };
}


function toDomain(api: ApiBudgetDomain): BudgetDomain {
  return {
    highway: api.highway,
    initialKm: api.initial_km,
    finalKm: api.final_km,
    snv: api.snv
  };
}


function uniqueValues(values: string[]): string[] {
  return Array.from(
    new Set(values.filter(value => value.length > 0))
  );
}
