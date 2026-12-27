import type { NerCalculationResponse } from '../core/integrations/ner/ner-station.models';

export type BudgetStatus = 'DRAFT' | 'ACTIVE' | 'FINALIZED';

export const BUDGET_STATUS_LABELS: Record<BudgetStatus, string> = {
  DRAFT: 'Rascunho',
  ACTIVE: 'Ativo',
  FINALIZED: 'Finalizado'
};

export interface BudgetDomain {
  highway: string;
  initialKm: string | null;
  finalKm: string | null;
  snv: string;
}

/** 13, passo 3: finalização (cópias do SICRO usadas e resultado guardado). */
export interface BudgetFinalization {
  finalizedAt: string;
  totalCost: string | null;
  totalPrice: string | null;
  inputValuesCopied: number;
  structuresCopied: number;
}

export interface Budget {
  id: string;
  projectId: string;
  description: string;
  sourceFileUf: string;
  /** Data-base monetária, em AAAA-MM-DD. */
  monetaryBaseDate: string;
  methodology: 'SC' | 'SN';
  typeSystem: 'ON' | 'DS' | 'NA';
  status: BudgetStatus;
  /** Só no orçamento finalizado. */
  finalization?: BudgetFinalization | null;
  /**
   * UC12: MANUAL (quantidade digitada) ou WORK_PLANS (soma das quantidades
   * dos planos de trabalho; o serviço não aceita quantidade digitada).
   */
  quantitySource?: QuantitySource;
  /** Ponto do canteiro de obras (o mesmo no canteiro, nos asfálticos e no NER). */
  site?: { latitude: number; longitude: number } | null;
  domains: BudgetDomain[];
  /** Rodovias dos trechos, para exibição. */
  highway: string;
  SNV: string[];
  /** Vem do cálculo do orçamento (UC-02); até lá, '—'. */
  totalCost: string;
  /** Total com BDI e o BDI em reais (calcular-orcamento); até lá, '—'. */
  totalPrice?: string;
  totalBdi?: string;
  services: ServiceItem[];
  /** Grupos de serviços (UC12), na ordem de exibição. */
  serviceGroups?: ServiceGroup[];
  /** BDIs cadastrados vinculados ao orçamento. */
  bdis: BudgetBdi[];
  /** NER (roçadas por ano) vinculado; referência para os serviços de roçada. */
  ner?: BudgetNer | null;
}

export type QuantitySource = 'MANUAL' | 'WORK_PLANS';

export interface BudgetNer {
  calculationId: number;
  ner: number;
  locationName: string;
  /** Dados persistidos para exibir o cálculo espacial sem recalculá-lo. */
  calculation?: NerCalculationResponse;
}

/**
 * Vínculo de um BDI cadastrado com o orçamento. As composições
 * apontam para o id do vínculo (budgetBdiId), não para o BDI.
 */
export interface BudgetBdi {
  id: string;
  bdiId: number;
  name: string;
  slug: string;
  /** BDI sobre o custo direto (%), o mesmo do cálculo do orçamento. */
  bdiPercent: string | null;
  compositionCount: number;
}

/** Grupo de serviços do orçamento (UC12): o mesmo no orçamento e no PATO. */
export interface ServiceGroup {
  id: string;
  code: string;
  description: string;
  position: number;
}

export interface ServiceItem {
  id?: string;
  /** Grupo do serviço (UC12); null quando sem grupo. */
  groupId?: string | null;
  code: string;
  description: string;
  unit: string;
  quantity: number;
  compositions: CompositionItem[];
}

export interface CompositionCatalogItem {
  code: string;
  description: string;
  referenceDate: string;
  referenceBaseDate: string,
  /** Unidade da composição persistida no orçamento ou obtida do catálogo. */
  unit?: string;
  factor: number;

  unitCost: string;
  totalCost: string;

  auxiliaryCompositions: CompositionReference[];
  fixedTimeCompositions: CompositionReference[];

  inputs: CompositionInput[];
}

export interface CompositionItem extends CompositionCatalogItem {
  /** Id da composição no orçamento (budget-engine). */
  id?: string;
  /** Id do vínculo de BDI do orçamento; null quando não definido. */
  budgetBdiId?: string | null;
  /** UC9: o FIT do orçamento entra no cálculo (marcado pelo usuário). */
  fitApplies?: boolean;
  /** Composição de transporte importada (UC10): id e código da principal. */
  transportParentId?: string | null;
  transportParentCode?: string;
  quantity: number;
  /** Do cálculo do orçamento: BDI (%) e preços com BDI; '—' até lá. */
  bdiPercent?: string | null;
  unitPrice?: string;
  totalPrice?: string;
}

export interface CompositionReference {
  code: string;
  description: string;
  unit: string;
  quantity: number;
}

export interface CompositionInput {
  id: number;
  inputGroup: string;
  genericItem: string;
  genericDescription: string;
  unit: string;
  inputQuantity: number;
  inputUse: number | null;
  proprietaryItem: string | null;
}

export interface EquipmentCalculationLine {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string;
  productive_value: string;
  unproductive_value: string;
  line_cost: string;
}

export interface LaborCalculationLine {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  monetary_value: string;
  line_cost: string;
}

export interface MaterialCalculationLine {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  monetary_value: string;
  line_cost: string;
}

export interface CompositionReferenceCalculationLine {
  group: string;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  child_unit_cost: string;
  line_cost: string;
}

export interface Composition {
  code: string;
  description: string;
  referenceBaseDate: string;

  factor: number;

  unitCost: string;
  totalCost: string;

  auxiliaryCompositions: CompositionReference[];
  fixedTimeCompositions: CompositionReference[];

  inputs: CompositionInput[];
}

export interface CompositionCalculationRequest {
  composition_code: string;
  source_file_uf: string;
  type_system: 'ON' | 'DS' | 'NA';
  methodology: 'SC' | 'SN';
  monetary_base_date: string;
  reference_base_date: string;
  /** FIT do orçamento (UC9). */
  fit_percentage?: string;
  /** 13: valores de insumo e estruturas do orçamento, por cima do SICRO. */
  input_values?: { code: string; value: string; classification: string | null }[];
  compositions?: Record<string, unknown>[];
}


export interface EquipmentLineResponse {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string;
  productive_value: string;
  unproductive_value: string;
  line_cost: string;
}

export interface LaborLineResponse {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  monetary_value: string;
  line_cost: string;
}

export interface MaterialLineResponse {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  monetary_value: string;
  line_cost: string;
}

export interface CompositionReferenceLineResponse {
  group: string;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  child_unit_cost: string;
  line_cost: string;
}

export interface CompositionCalculationLinesResponse {
  equipment: EquipmentLineResponse[];
  labor: LaborLineResponse[];
  materials: MaterialLineResponse[];
  composition_references: CompositionReferenceLineResponse[];
}

export interface CompositionCalculationDetail {
  composition_id: string;
  reference_base_date: string;
  unit_cost: number;
  detail: CompositionCalculationLinesResponse;
}