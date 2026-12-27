import {
  Budget,
  BudgetBdi,
  BudgetDomain,
  CompositionItem,
  ServiceGroup,
  ServiceItem
} from '../../../models/budget.model';

import {
  Project
} from '../../../models/project.model';

import {
  ApiBudget,
  ApiBudgetBdi,
  ApiBudgetComposition,
  ApiBudgetDetail,
  ApiBudgetDomain,
  ApiBudgetService,
  ApiBudgetServiceGroup,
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
    budgets,
    teamId: api.team_id ?? null,
    ownerUserId: api.owner_user_id ?? null,
    ownerEmail: api.owner_email ?? ''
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

  const bdis =
    'bdis' in api
      ? api.bdis.map(toBudgetBdi)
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
    finalization:
      'finalization' in api && api.finalization
        ? {
            finalizedAt: api.finalization.finalized_at,
            totalCost: api.finalization.total_cost,
            totalPrice: api.finalization.total_price,
            inputValuesCopied: api.finalization.input_values_copied,
            structuresCopied: api.finalization.structures_copied,
          }
        : null,
    quantitySource: api.quantity_source ?? 'MANUAL',
    site:
      api.site_latitude !== null && api.site_latitude !== undefined &&
      api.site_longitude !== null && api.site_longitude !== undefined
        ? { latitude: Number(api.site_latitude), longitude: Number(api.site_longitude) }
        : null,
    domains,
    highway: uniqueValues(domains.map(domain => domain.highway)).join(', '),
    SNV: uniqueValues(domains.map(domain => domain.snv)),
    totalCost: NOT_CALCULATED,
    totalPrice: NOT_CALCULATED,
    totalBdi: NOT_CALCULATED,
    services,
    serviceGroups:
      'service_groups' in api && api.service_groups
        ? api.service_groups.map(toServiceGroup)
        : [],
    bdis,
    ner:
      'ner' in api && api.ner
        ? {
          calculationId: api.ner.calculation_id,
          ner: api.ner.ner,
          locationName: api.ner.location_name,
          ...(api.ner.calculation ? { calculation: api.ner.calculation } : {})
        }
        : null
  };
}


export function toServiceGroup(api: ApiBudgetServiceGroup): ServiceGroup {
  return {
    id: String(api.id),
    code: api.code,
    description: api.description,
    position: api.position
  };
}


export function toService(api: ApiBudgetService): ServiceItem {
  const quantity = Number(api.quantity);

  return {
    id: String(api.id),
    groupId: api.group_id ? String(api.group_id) : null,
    code: api.code,
    description: api.description,
    unit: api.unit,
    quantity,
    compositions: withTransportsAfterParents(
      api.compositions.map(composition => toComposition(composition, quantity))
    )
  };
}


/**
 * Cada composição de transporte importada (UC10) logo depois da composição
 * principal que ela transporta, com o código da principal.
 */
export function withTransportsAfterParents(compositions: CompositionItem[]): CompositionItem[] {
  const byId = new Map(compositions.map(item => [item.id, item]));
  const children = new Map<string, CompositionItem[]>();
  const ordered: CompositionItem[] = [];

  for (const item of compositions) {
    const parent = item.transportParentId ? byId.get(item.transportParentId) : undefined;
    if (parent?.id) {
      item.transportParentCode = parent.code;
      children.set(parent.id, [...(children.get(parent.id) ?? []), item]);
    }
  }
  for (const item of compositions) {
    if (item.transportParentId && item.transportParentCode) {
      continue;
    }
    ordered.push(item, ...(item.id ? children.get(item.id) ?? [] : []));
  }
  return ordered;
}


export function toComposition(
  api: ApiBudgetComposition,
  serviceQuantity: number
): CompositionItem {
  const factor = Number(api.factor);

  return {
    id: String(api.id),
    code: api.composition_id,
    unit: api.unit ?? '',
    budgetBdiId:
      api.budget_bdi_id === null ? null : String(api.budget_bdi_id),
    fitApplies: api.fit_applies ?? false,
    transportParentId:
      api.transport_parent_id ? String(api.transport_parent_id) : null,
    // A descrição vem do catálogo; o orçamento guarda só o código.
    description: api.composition_id,
    referenceDate: api.reference_base_date,
    referenceBaseDate: api.reference_base_date,
    factor,
    // Mesma regra da tela: quantidade do serviço × fator.
    quantity: serviceQuantity * factor,
    unitCost: NOT_CALCULATED,
    totalCost: NOT_CALCULATED,
    unitPrice: NOT_CALCULATED,
    totalPrice: NOT_CALCULATED,
    bdiPercent: null,
    auxiliaryCompositions: [],
    fixedTimeCompositions: [],
    inputs: []
  };
}


export function toBudgetBdi(api: ApiBudgetBdi): BudgetBdi {
  return {
    id: String(api.id),
    bdiId: api.bdi_id,
    name: api.bdi_name,
    slug: api.bdi_slug,
    bdiPercent: api.bdi_percent ?? null,
    compositionCount: api.composition_count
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
