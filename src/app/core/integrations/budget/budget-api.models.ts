import type { NerCalculationResponse } from '../ner/ner-station.models';

/*
 * ============================================================
 * CONTRATO DA API DE PROJETOS E ORÇAMENTOS (BUDGET-ENGINE)
 * ============================================================
 *
 * Formato recebido e enviado pelas operações do gateway
 * (listar-projetos, criar-orcamento, ...). Os decimais vêm como
 * texto e as datas em AAAA-MM-DD.
 *
 * As telas não usam estes tipos diretamente: o ProjectService
 * converte para os modelos de models/ (ver budget-api.mapper.ts).
 */

export type ApiMethodology = 'SC' | 'SN';

export type ApiTypeSystem = 'ON' | 'DS' | 'NA';

export type ApiBudgetStatus = 'DRAFT' | 'ACTIVE' | 'FINALIZED';


export interface ApiProject {
  id: number;
  code: string;
  description: string;
  budget_count: number;
  /** Equipe dona (manifold-api); null = só o dono vê. */
  team_id?: number | null;
  owner_user_id?: number | null;
  owner_email?: string;
  created_at: string;
  updated_at: string;
}

export interface ApiProjectInput {
  code: string;
  description: string;
  team_id?: number | null;
}


export interface ApiBudgetDomain {
  id?: number;
  highway: string;
  initial_km: string | null;
  final_km: string | null;
  snv: string;
}

export interface ApiBudgetComposition {
  id: number;
  label: number;
  composition_id: string;
  unit?: string;
  reference_base_date: string;
  factor: string;
  budget_bdi_id: number | null;
  /** UC9: o FIT do orçamento entra no cálculo desta composição. */
  fit_applies?: boolean;
  /**
   * Composição principal do mesmo serviço quando esta é uma composição de
   * transporte importada pelos transportes do orçamento (UC10).
   */
  transport_parent_id?: number | null;
}

/** Grupo de serviços do orçamento (UC12). */
export interface ApiBudgetServiceGroup {
  id: number;
  code: string;
  description: string;
  position: number;
}

export type ApiBudgetServiceGroupInput = Partial<Omit<ApiBudgetServiceGroup, 'id'>>;

export interface ApiBudgetService {
  id: number;
  group_id?: number | null;
  label: number;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  /** Serviço de transporte do comportamento antigo do UC10 (um serviço por transporte); '' nos do usuário. */
  generated_transport_code?: string;
  compositions: ApiBudgetComposition[];
}

export interface ApiBudget {
  id: number;
  project_id: number;
  description: string;
  source_file_uf: string;
  methodology: ApiMethodology;
  type_system: ApiTypeSystem;
  monetary_base_date: string;
  status: ApiBudgetStatus;
  domains: ApiBudgetDomain[];
  /** UC12: MANUAL (digitada) ou WORK_PLANS (soma dos planos de trabalho). */
  quantity_source?: ApiQuantitySource;
  /** Ponto do canteiro de obras (canteiro, asfálticos e NER). */
  site_latitude?: string | null;
  site_longitude?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiBudgetBdi {
  id: number;
  bdi_id: number;
  bdi_name: string;
  bdi_slug: string;
  /** BDI sobre o custo direto (%), pelas parcelas atuais; null se não fecham. */
  bdi_percent?: string | null;
  composition_count: number;
  created_at: string;
}

/** Resumo do NER vinculado ao orçamento (detalhe do orçamento). */
export interface ApiBudgetNerSummary {
  calculation_id: number;
  ner: number;
  location_name: string;
  /** Snapshot completo para reconstituir mapa e memória do cálculo vinculado. */
  calculation?: NerCalculationResponse;
}

export interface ApiBudgetDetail extends ApiBudget {
  services: ApiBudgetService[];
  service_groups?: ApiBudgetServiceGroup[];
  bdis: ApiBudgetBdi[];
  ner?: ApiBudgetNerSummary | null;
  /** 13, passo 3: resumo da finalização; null se não finalizado. */
  finalization?: ApiBudgetFinalizationSummary | null;
}

/** 13, passo 3: o que a finalização copiou e o resultado guardado. */
export interface ApiBudgetFinalizationSummary {
  finalized_at: string;
  finalized_by_user_id: number | null;
  /** Total calculado com o SICRO do dia, antes das cópias. */
  total_cost_before: string | null;
  total_cost: string | null;
  total_price: string | null;
  input_values_copied: number;
  structures_copied: number;
  /** Itens de transporte/auxiliares que o SICRO não tem como composição. */
  missing_structures: string[];
  /** Planos de trabalho com o resultado guardado. */
  plans: number[];
}

/** consultar-finalizacao / finalizar-orcamento / reabrir-orcamento. */
export interface ApiBudgetFinalization {
  budget_id: number;
  budget_status: ApiBudgetStatus;
  finalization: ApiBudgetFinalizationSummary | null;
}

/** consultar-dados-calculo-orcamento: o que vai no corpo do composition-engine. */
export interface ApiBudgetCalculationData extends ApiBudgetFinalization {
  /** own/group/unit: item próprio (UC-19), fora do SICRO. */
  input_values: {
    code: string;
    value: string;
    classification: string | null;
    own?: boolean;
    group?: string;
    unit?: string;
  }[];
  /** UC-19: itens próprios sem preço no projeto ou sem reajuste. */
  warnings?: string[];
  /** Estruturas no formato do composition-engine, por data-base de referência. */
  compositions_by_base_date: Record<string, Record<string, unknown>[]>;
}

/** consultar/vincular-ner-orcamento: o cálculo completo, ou null. */
export interface ApiBudgetNer {
  budget_id: number;
  calculation: NerCalculationResponse | null;
  linked_at: string | null;
}

export interface ApiBudgetInput {
  description?: string;
  source_file_uf?: string;
  methodology?: ApiMethodology;
  type_system?: ApiTypeSystem;
  monetary_base_date?: string;
  status?: ApiBudgetStatus;
  domains?: Omit<ApiBudgetDomain, 'id'>[];
  quantity_source?: ApiQuantitySource;
}

export interface ApiBudgetServiceInput {
  code: string;
  description: string;
  unit: string;
  quantity: string;
  /** null tira o serviço do grupo. */
  group_id?: number | null;
}

export interface ApiBudgetCompositionInput {
  composition_id: string;
  unit: string;
  reference_base_date: string;
  factor: string;
  budget_bdi_id?: number;
}

/** Alteração de uma composição do orçamento: fator, BDI e FIT. */
export interface ApiBudgetCompositionUpdate {
  factor?: string;
  /** null retira o BDI da composição. */
  budget_bdi_id?: number | null;
  fit_applies?: boolean;
}


/*
 * Cálculo do orçamento (calcular-orcamento). O budget-engine não
 * grava custos: recalcula a cada pedido, pelo composition-engine.
 */
export interface ApiBudgetCalculationRequest {
  budget_id: string;
  project_id: string;
  source_file_uf: string;
  methodology: string;
  type_system: string;
  monetary_base_date: string;
  services: {
    id: string;
    code: string;
    description: string;
    unit: string;
    quantity: string;
    compositions: {
      composition_id: string;
      reference_base_date: string;
      factor: string;
      /** Vínculo de BDI do orçamento; null = sem BDI (preço = custo). */
      budget_bdi_id: string | null;
    }[];
  }[];
}

export interface ApiBudgetCalculationIssue {
  code: string;
  severity: string;
  entity: string;
  entity_id: string;
  message: string;
}

export interface ApiCalculatedComposition {
  composition_id: string;
  reference_base_date: string;
  factor: string;
  unit_cost: string;
  total_cost: string;
  budget_bdi_id?: string | null;
  /** BDI sobre o custo direto, em %; null sem BDI. */
  bdi_percent?: string | null;
  unit_price?: string;
  total_price?: string;
  /** UC10: transporte por unidade já incluído em unit_cost (modo EMBEDDED). */
  transport_unit_cost?: string;
}

export interface ApiCalculatedService {
  id: string;
  code: string;
  unit_cost: string;
  total_cost: string;
  unit_price?: string;
  total_price?: string;
  compositions: ApiCalculatedComposition[];
}

export interface ApiBudgetCalculationResponse {
  calculation_id: string;
  /** null quando alguma issue é CRITICAL. */
  budget: {
    total_cost: string;
    /** Soma dos preços com BDI. */
    total_price?: string;
    total_bdi?: string;
    services: ApiCalculatedService[];
  } | null;
  issues: ApiBudgetCalculationIssue[];
}

/** GET budgets/<id>/abc/compositions (curva-abc-composicoes). */
export interface ApiAbcCompositionItem {
  order: number;
  composition_id: string;
  reference_base_date: string;
  quantity: string;
  unit_cost: string;
  total_cost: string;
  total_price: string;
  /** Percentual de 0 a 100. */
  participation: string;
  accumulated_participation: string;
  classification: 'A' | 'B' | 'C';
  service_codes: string[];
}

export interface ApiAbcCompositions {
  budget_id: number;
  calculation_id: string;
  monetary_base_date: string;
  /** null quando alguma issue é CRITICAL: sem custo não há curva. */
  curve: {
    a_limit: string;
    b_limit: string;
    total_cost: string;
    total_price: string;
    composition_count: number;
    classes: {
      classification: 'A' | 'B' | 'C';
      count: number;
      total_cost: string;
      participation: string;
    }[];
    items: ApiAbcCompositionItem[];
  } | null;
  issues: ApiBudgetCalculationIssue[];
}

/** GET/PUT budgets/<id>/schedule (consultar-cronograma, atualizar-cronograma). */
export interface ApiBudgetScheduleService {
  service_id: number;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  /** Preço com BDI do serviço; null se o cálculo falhou. */
  total_value: string | null;
  /** Percentual de 0 a 100, um por mês. */
  percentages: string[];
  values: string[] | null;
  /** Sem distribuição gravada: o backend usa a uniforme. */
  default_distribution: boolean;
}

export interface ApiBudgetSchedule {
  budget_id: number;
  budget_status: ApiBudgetStatus;
  calculation_id?: string;
  monetary_base_date: string;
  schedule: {
    duration_months: number;
    start_month: string;
    updated_at: string;
    months: { number: number; date: string; label: string }[];
    services: ApiBudgetScheduleService[];
    /** null quando alguma issue é CRITICAL. */
    totals: {
      total_value: string;
      monthly_average: string;
      monthly_values: string[];
      monthly_percentages: string[];
      accumulated_values: string[];
      accumulated_percentages: string[];
    } | null;
  } | null;
  issues: ApiBudgetCalculationIssue[];
  /** UC12: soma dos cronogramas dos planos de trabalho (somente leitura). */
  aggregated?: boolean;
  /** Quantidades digitadas sem cronograma próprio: meses dos planos sobre os valores do orçamento. */
  plans_calendar?: boolean;
  plans?: {
    plan_id: number;
    name: string;
    start_month: string | null;
    duration_months: number | null;
    total_value: string | null;
  }[];
  /** Cronograma de um plano de trabalho. */
  plan_id?: number;
  plan_name?: string;
  plan_start_date?: string;
  plan_end_date?: string;
}

export interface ApiBudgetScheduleInput {
  duration_months: number;
  /** AAAA-MM ou AAAA-MM-DD; vale o mês. */
  start_month: string;
  distributions?: { service_id: number; percentages: string[] }[];
}

/** GET budgets/<id>/abc/inputs (curva-abc-insumos). */
export interface ApiAbcInputItem {
  order: number;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string | null;
  productive_quantity: string | null;
  unproductive_quantity: string | null;
  productive_price: string | null;
  unproductive_price: string | null;
  total_cost: string;
  /** Percentual de 0 a 100, dentro do grupo. */
  participation: string;
  accumulated_participation: string;
  classification: 'A' | 'B' | 'C';
  composition_codes: string[];
}

export interface ApiAbcInputGroup {
  group: 'MA' | 'MO' | 'EQ';
  total_cost: string;
  input_count: number;
  classes: {
    classification: 'A' | 'B' | 'C';
    count: number;
    total_cost: string;
    participation: string;
  }[];
  items: ApiAbcInputItem[];
}

export interface ApiAbcInputs {
  budget_id: number;
  monetary_base_date: string;
  /** null quando alguma composição não se calcula. */
  curve: {
    a_limit: string;
    b_limit: string;
    compositions_cost: string;
    inputs_cost: string;
    fic_cost: string;
    rounding: string;
    /** Composições que mais pesam na diferença (diagnóstico). */
    rounding_by_composition?: { composition_id: string; value: string }[];
    group_totals: Record<string, string>;
    groups: ApiAbcInputGroup[];
  } | null;
  issues: ApiBudgetCalculationIssue[];
  /** Composições distintas lidas do cache (hits) e calculadas agora (misses). */
  cache?: {
    hits: number;
    misses: number;
    refreshed: boolean;
  };
}


/*
 * Transportes do orçamento (UC10): relatório auxiliar. Massas em t,
 * distâncias em km, momentos em t·km; decimais em texto.
 */
export type ApiTransportMode = 'EMBEDDED' | 'SERVICES';

export type ApiTransportVia = 'LN' | 'RP' | 'PV' | 'FO';

export interface ApiTransportRoute {
  origin: string;
  /** Local de fornecimento cadastrado (UC15) de onde o material sai. */
  supplier_location_id?: number | null;
  destination: string;
  km_ln: string;
  km_rp: string;
  km_pv: string;
  km_fo: string;
  total_km?: string;
}

export interface ApiTransportLine {
  via: ApiTransportVia;
  transport_code: string;
  transport_description: string;
  transport_unit: string;
  factor: string;
  mass: string;
  km: string;
  momentum: string;
}

export interface ApiTransportItem {
  item_code: string;
  item_description: string;
  item_unit: string;
  item_group: string | null;
  mass_per_unit: string;
  mass: string;
  route: ApiTransportRoute | null;
  momentum: string;
  dmt: string | null;
  transports: ApiTransportLine[];
}

export interface ApiTransportService {
  service_id: number;
  label: number;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  items: ApiTransportItem[];
}

export interface ApiTransportMaterial {
  item_code: string;
  item_description: string;
  item_unit: string;
  item_group: string | null;
  mass: string;
  momentum: string;
  dmt: string | null;
  services: number;
  services_without_route: number;
}

export interface ApiTransportTotal {
  transport_code: string;
  transport_description: string;
  transport_unit: string;
  via: ApiTransportVia;
  momentum: string;
}

/**
 * Composição de transporte importada no serviço da composição principal
 * (modo SERVICES): fator = momento por unidade do serviço (t·km).
 */
export interface ApiImportedTransportComposition {
  id: number;
  service_id: number;
  service_label: number;
  service_code: string;
  label: number;
  composition_id: string;
  transport_description: string;
  reference_base_date: string;
  factor: string;
  /** Quantidade do serviço × fator (t·km). */
  momentum: string;
  parent_id: number;
  parent_label: number;
  parent_composition_id: string;
}

export interface ApiBudgetTransports {
  budget_id: number;
  budget_status: string;
  mode: ApiTransportMode;
  mass_unit: string;
  distance_unit: string;
  complete: boolean;
  services: ApiTransportService[];
  materials: ApiTransportMaterial[];
  transports: ApiTransportTotal[];
  transport_compositions: ApiImportedTransportComposition[];
  issues: ApiBudgetCalculationIssue[];
}

export interface ApiTransportRouteInput extends ApiTransportRoute {
  service_id: number;
  item_code: string;
}


// ==========================================================
// MOBILIZAÇÃO DE EQUIPAMENTOS (UC16)
// ==========================================================

/** Em conjunto transportador, por meios próprios ou fora da mobilização. */
export type ApiMobilizationMode = 'TRANSPORTED' | 'SELF_PROPELLED' | 'EXCLUDED';

export interface ApiMobilizationTransporter {
  code: string;
  description: string;
  /** CHP (R$/h) na UF, data-base e desoneração do orçamento. */
  productive_price: string | null;
}

export interface ApiMobilizationRoute {
  origin: string;
  supplier_location_id: number | null;
  destination: string;
  km_ln: string;
  km_rp: string;
  km_pv: string;
  total_km: string;
  /** km/h. */
  speed_ln: string;
  speed_rp: string;
  speed_pv: string;
  /** Carga e descarga por viagem (h). */
  loading_hours: string;
  one_way_hours: string;
}

export interface ApiMobilizationEquipment {
  code: string;
  description: string;
  productive_price: string | null;
  unproductive_price: string | null;
  composition_codes: string[];
  quantity: number;
  mode: ApiMobilizationMode;
  /** Ainda nos padrões (nada gravado para ele). */
  default: boolean;
  transporter: ApiMobilizationTransporter | null;
  transporter_hours: string;
  equipment_hours: string;
  trip_cost: string | null;
  mobilization_cost: string | null;
  demobilization_cost: string | null;
  total_cost: string | null;
}

/** Composição própria da mobilização (veículos autopropelidos e
 * transportadores), criada ou atualizada ao gravar a mobilização. */
export interface ApiMobilizationComposition {
  main_id?: number;
  main_code: string | null;
  description?: string;
  service_id: number | null;
  service_code: string | null;
  in_budget?: boolean;
  created: boolean;
  updated_at?: string;
  messages: string[];
}

export interface ApiBudgetMobilization {
  budget_id: number;
  budget_status: string;
  monetary_base_date: string;
  complete: boolean;
  route: ApiMobilizationRoute;
  default_transporter_code: string;
  transporters: ApiMobilizationTransporter[];
  equipments: ApiMobilizationEquipment[];
  mobilization_cost: string | null;
  demobilization_cost: string | null;
  total_cost: string | null;
  issues: ApiBudgetCalculationIssue[];
  /** Ausente em respostas antigas. */
  composition?: ApiMobilizationComposition | null;
}

export interface ApiMobilizationEquipmentInput {
  code: string;
  /** true volta o equipamento aos padrões. */
  default?: boolean;
  quantity?: number;
  mode?: ApiMobilizationMode;
  /** Vazio = transportador padrão do orçamento. */
  transporter_code?: string;
}

export interface ApiMobilizationInput {
  origin?: string;
  supplier_location_id?: number | null;
  destination?: string;
  km_ln?: string;
  km_rp?: string;
  km_pv?: string;
  speed_ln?: string;
  speed_rp?: string;
  speed_pv?: string;
  loading_hours?: string;
  default_transporter_code?: string;
  equipments?: ApiMobilizationEquipmentInput[];
}

// ==========================================================
// FIT — FATOR DE INTERFERÊNCIA DO TRÁFEGO (UC9)
// ==========================================================

export interface ApiFitMethod {
  code: string;
  label: string;
}

/** Composição do orçamento e a sua marca de FIT (só leitura aqui). */
export interface ApiFitComposition {
  id: number;
  service_id: number;
  service_code: string;
  service_description: string;
  composition_id: string;
  fit_applies: boolean;
}

export interface ApiFitStretch {
  snv: string;
  start: string;
  end: string;
  length_km: string;
  base_vmd: number;
  projected_vmd: number;
  /** Frações: 0.0193 = 1,93%. */
  proportion: string;
  fit: string;
  weighted_fit: string;
}

export interface ApiFitUrbanCenter {
  city: string;
  perimeter_km: string;
  factor: string;
  proportion: string;
  interference: string;
}

export interface ApiFitIssue {
  code: string;
  severity: string;
  entity_id: string | null;
  message: string;
}

export interface ApiBudgetFit {
  budget_id: number;
  budget_status: string;
  /** false = nada gravado: o FIT não entra no cálculo. */
  configured: boolean;
  method: string;
  methods: ApiFitMethod[];
  base_year: number;
  target_year: number;
  growth_rate: string;
  compositions: ApiFitComposition[];
  curve: {
    origin_vmd: number;
    vmd_per_percent: number;
    checked_min_vmd: number;
    checked_max_vmd: number;
  };
  stretches: ApiFitStretch[];
  urban_centers: ApiFitUrbanCenter[];
  result: {
    total_km: string;
    weighted_vmd: number;
    weighted_fit: string;
    urban_interference: string;
    fit: string;
  };
  issues: ApiFitIssue[];
}

export interface ApiFitStretchInput {
  snv: string;
  start: string;
  end: string;
  length_km: string;
  base_vmd: number;
}

export interface ApiFitUrbanCenterInput {
  city: string;
  perimeter_km: string;
  factor: string;
}

/** As listas trocam a lista gravada inteira. */
export interface ApiFitInput {
  method?: string;
  base_year?: number;
  target_year?: number;
  growth_rate?: string;
  stretches?: ApiFitStretchInput[];
  urban_centers?: ApiFitUrbanCenterInput[];
}


// ==========================================================
// MATERIAIS ASFÁLTICOS (UC11)
// ==========================================================

export interface ApiAsphaltOrigin {
  id: number;
  name: string;
  /** refinaria, distribuidora ou outra. */
  kind: string;
  latitude: string | null;
  longitude: string | null;
  /** km em linha reta até a obra; nulo sem coordenadas da obra ou da origem. */
  straight_km: string | null;
  /** Linha reta × fator de sinuosidade: sugestão para a via pavimentada. */
  suggested_km: string | null;
  municipality: string;
  uf: string;
  /** Materiais SICRO fornecidos; vazio = todos. */
  material_codes: string[];
  km_ln: string;
  km_rp: string;
  km_pv: string;
  km_fo: string;
  total_km: string;
  /** Pedágio da rota (R$/t, na data-base). */
  toll?: string;
}

/** Parcela variável da equação tarifária (Portaria DNIT 1977/2017) de uma via. */
export interface ApiAsphaltFreightLine {
  via: ApiTransportVia;
  km: string;
  /** R$/t·km de 07/2014 (0,253 pavimentada, 0,299 revestimento primário, 0,412 leito natural). */
  coefficient: string;
  cost: string;
}

/** Um material numa origem: decimais como texto, nulos quando falta algo. */
export interface ApiAsphaltOriginPrice {
  origin_id: number;
  /** Alíquota da aresta do grafo do ICMS: UF da origem → UF da obra. */
  icms: string | null;
  /** Aresta usada: "MG → GO", ou "MG → GO + DIFAL" na obra. */
  icms_route?: string;
  /** Na obra, fora da UF: a interestadual e o DIFAL que completa a interna do destino. */
  icms_interstate?: string | null;
  icms_difal?: string | null;
  /** ICMS + PIS + COFINS (%) da aquisição. */
  tax_rate?: string | null;
  anp_month: string | null;
  anp_locality: string | null;
  anp_price: string | null;
  adjustment_factor: string | null;
  adjusted_price: string | null;
  /** Aquisição sem BDI (preço nas composições) e com BDI. */
  acquisition_price?: string | null;
  price_with_taxes: string | null;
  freight_lines: ApiAsphaltFreightLine[];
  /** Equação tarifária em 07/2014, reajuste de Pavimentação e pedágio. */
  freight_base?: string | null;
  freight_factor?: string | null;
  toll?: string | null;
  /** Frete na data-base (sem ICMS), transporte com ICMS sem BDI e com BDI. */
  freight: string | null;
  freight_price?: string | null;
  freight_with_taxes: string | null;
  delivered_price: string | null;
  /** Art. 4º: a origem serve para o produto. */
  eligible?: boolean;
  adopted: boolean;
  error: string | null;
}

/** Cálculo por produto da ANP (vinculado a materiais do SICRO no orçamento); valores em R$/t. */
export interface ApiAsphaltProduct {
  id: number;
  name: string;
  unit: string;
  sicro_codes: string[];
  /** Família do reajuste: CAP, ADP ou EMULSAO. */
  family?: string;
  modified?: boolean;
  index_name?: string | null;
  /** Origens com preço posto na obra no estudo comparativo (art. 5º). */
  compared_origins?: number;
  adopted_origin_id: number | null;
  adopted_price: string | null;
  origins: ApiAsphaltOriginPrice[];
}

/** Material asfáltico do SICRO vinculado a produto da ANP. */
export interface ApiAsphaltMaterial {
  code: string;
  description: string;
  unit: string;
  anp_product_id: number;
  anp_product_name: string;
  adopted_origin_id: number | null;
  /** Preço nas composições: ANP reajustada + ICMS + PIS + COFINS, sem BDI e sem frete. */
  composition_price?: string | null;
  composition_origin?: string | null;
  composition_error?: string | null;
  /** Transporte (R$/t) da composição de transporte: frete com ICMS, sem BDI. */
  freight_price?: string | null;
  freight_origin?: string | null;
  freight_error?: string | null;
  /** Substituição do material do SICRO no orçamento (Cotações ou esta tela). */
  substitution?: { id: number; code: string; description: string; source: ApiSubstitutionSource } | null;
  /** Composições próprias criadas nesta tela (aquisição e transporte). */
  own_composition?: ApiAsphaltOwnComposition | null;
}

/** Vínculo material asfáltico do SICRO → produto da ANP (app anp do budget-engine). */
export interface ApiAnpMaterialLink {
  sicro_code: string;
  sicro_description: string;
  sicro_unit: string;
  anp_product_id: number | null;
  anp_product_name: string | null;
  /** Produto que o pricebook-engine sugere; não entra no cálculo. */
  suggested_product_id: number | null;
  suggested_product_name: string;
}

export interface ApiBudgetAnpMaterials {
  budget_id: number;
  budget_status: string;
  materials: ApiAnpMaterialLink[];
  anp_products: { id: number; name: string; discontinued_after: string | null }[];
  messages: string[];
}

export type ApiAsphaltCompositionKind = 'ACQUISITION' | 'TRANSPORT';

/** Uma composição própria da tela e os serviços em que está. */
export interface ApiAsphaltOwnItem {
  id: number;
  code: string;
  description: string;
  service_ids: number[];
}

export interface ApiAsphaltOwnComposition {
  id: number;
  /** "Aquisição de <material>". */
  acquisition: ApiAsphaltOwnItem | null;
  /** "Transporte de <material>". */
  transport: ApiAsphaltOwnItem | null;
  /** Antiga principal "Fornecimento e transporte" (não é mais criada). */
  combined: ApiAsphaltOwnItem | null;
  /** Insumo próprio do frete da portaria na composição de transporte. */
  freight_item?: { id: number; code: string; description: string } | null;
  origin_id: number | null;
  origin_name: string;
}

/** Criar "Aquisição de" ou "Transporte de" o material no serviço (existente ou novo). */
export interface ApiAsphaltCompositionInput {
  material_code: string;
  kind: ApiAsphaltCompositionKind;
  factor: string;
  budget_bdi_id: number;
  service_id?: number | null;
  new_service?: { code?: string; description: string; unit: string; quantity?: string } | null;
}

export interface ApiBudgetAsphaltMaterials {
  budget_id: number;
  /** Na gravação do ponto do canteiro: o NER vinculado recalculado nele. */
  site_messages?: string[];
  budget_status: string;
  uf: string;
  /** UF da obra adotada no grafo do ICMS (a da configuração ou, vazia, a do orçamento). */
  destination_uf?: string;
  /** As 27 UFs, para escolher a da obra. */
  ufs?: string[];
  /** Hipóteses de ICMS do comprador: OBRA (consumidor final, com DIFAL), USINA (contribuinte), ORIGEM (DNIT). */
  icms_regimes?: { code: string; label: string; description: string }[];
  monetary_base_date: string;
  target_month: string;
  config: {
    budget_bdi_id: number | null;
    /** Séries do reajuste (nulo = pelo nome): CAP, ADP, emulsão e transporte. */
    index_cap_id: number | null;
    index_adp_id: number | null;
    index_emulsion_id: number | null;
    index_transport_id: number | null;
    pis_percent: string;
    cofins_percent: string;
    destination: string;
    /** UF da obra no grafo do ICMS; vazio = a UF do orçamento. */
    destination_uf?: string;
    icms_regime?: string;
    destination_latitude: string | null;
    destination_longitude: string | null;
    route_factor: string;
  };
  /** Séries em uso no reajuste (Portaria DNIT 1977/2017). */
  indexes?: {
    acquisition: Record<string, ApiAsphaltSeries | null>;
    transport: ApiAsphaltSeries | null;
    transport_factor: string | null;
  };
  freight_equation?: { reference_month: string; fixed: string; coefficients: Record<string, string> };
  families?: { code: string; name: string }[];
  bdi: { budget_bdi_id: number; name: string; factor: string; percent: string } | null;
  budget_bdis: { id: number; name: string }[];
  origins: ApiAsphaltOrigin[];
  products: ApiAsphaltProduct[];
  materials: ApiAsphaltMaterial[];
  messages: string[];
  /** Só na resposta de criar as composições. */
  created?: {
    material_code: string;
    kind: ApiAsphaltCompositionKind;
    id: number;
    code: string;
    description: string;
    service_id: number | null;
    budget_composition_id: number | null;
    warnings: string[];
  };
}

export interface ApiAsphaltSeries {
  id: number;
  name: string;
  label: string;
}

export interface ApiAsphaltConfigInput {
  budget_bdi_id?: number | null;
  index_cap_id?: number | null;
  index_adp_id?: number | null;
  index_emulsion_id?: number | null;
  index_transport_id?: number | null;
  pis_percent?: string;
  cofins_percent?: string;
  destination?: string;
  destination_uf?: string;
  icms_regime?: string;
  /** Latitude e longitude vão juntas (ou ambas nulas). */
  destination_latitude?: string | null;
  destination_longitude?: string | null;
  route_factor?: string;
}

export interface ApiAsphaltRouteInput {
  origin_id: number;
  km_ln: string;
  km_rp: string;
  km_pv: string;
  km_fo: string;
  /** Pedágio (R$/t). */
  toll?: string;
}


// ==========================================================
// TRANSPORTE DE UMA COMPOSIÇÃO (detalhe da composição, UC10)
// ==========================================================

export interface ApiCompositionTransportLine {
  item_code: string;
  item_description: string;
  item_unit: string;
  via: ApiTransportVia;
  /** t por unidade da composição. */
  factor: string;
  km: string;
  transport_code: string;
  transport_description: string;
  transport_unit: string;
  /** R$/t·km; null sem rota ou sem preço. */
  transport_unit_cost: string | null;
  /** R$ por unidade da composição; null sem rota ou sem preço. */
  cost: string | null;
  has_route: boolean;
}

export interface ApiCompositionTransport {
  mode: ApiTransportMode;
  service: { id: number; code: string; description: string };
  composition_id: string;
  reference_base_date: string;
  lines: ApiCompositionTransportLine[];
  /** Soma das linhas: o que o modo EMBEDDED soma ao custo unitário. */
  transport_unit_cost: string;
  issues: ApiBudgetCalculationIssue[];
}


// ==========================================================
// COMENTÁRIOS DE REVISÃO DO ORÇAMENTO
// ==========================================================

export type ApiCommentStatus = 'OPEN' | 'ACCEPTED' | 'REJECTED';

export interface ApiBudgetComment {
  id: number;
  budget_id: number;
  service_id: number | null;
  service_code: string | null;
  budget_composition_id: number | null;
  composition_id: string | null;
  text: string;
  author_email: string;
  status: ApiCommentStatus;
  response: string;
  resolved_by_email: string;
  resolved_at: string | null;
  created_at: string;
}

export interface ApiBudgetCommentInput {
  text: string;
  service_id?: number | null;
  budget_composition_id?: number | null;
}



/*
 * Planos de trabalho (UC12). A estrutura é a do orçamento (grupos, serviços
 * e composições); o plano guarda as medições de cada serviço e tem um
 * cronograma próprio. Com quantity_source=WORK_PLANS a quantidade de cada
 * serviço do orçamento é a soma dos planos.
 */
export type ApiQuantitySource = 'MANUAL' | 'WORK_PLANS';
export type ApiWorkPlanMode = 'INDEPENDENT' | 'REPEAT';
export type ApiQuantityMode = 'INVENTORY_X_EFFORT' | 'DIRECT';
export type ApiEffortSource = 'MANUAL' | 'NER';

export interface ApiWorkPlanStructureService {
  id: number;
  group_id: number | null;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  compositions: {
    id: number;
    composition_id: string;
    reference_base_date: string;
    factor: string;
    /** Unidade gravada quando a composição entrou no orçamento. */
    unit?: string;
    /** FIT configurado na composição do orçamento, compartilhado por todos os planos. */
    fit_applies?: boolean;
  }[];
}

export interface ApiWorkPlanSummary {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  mode: ApiWorkPlanMode;
  source_plan_id: number | null;
  source_plan_name: string | null;
  measured_services: number;
  has_schedule: boolean;
}

export interface ApiWorkPlanMeasurement {
  service_id: number;
  /** Medição herdada do plano repetido. */
  inherited: boolean;
  quantity_mode: ApiQuantityMode;
  inventory_quantity: string;
  inventory_unit: string;
  effort_source: ApiEffortSource;
  effort_level: string;
  effort_unit: string;
  direct_quantity: string;
  justification: string;
  /** Justificativa de cada composição do serviço no plano (id → texto). */
  composition_justifications?: Record<string, string>;
  quantity: string;
  compositions: { id: number; quantity: string }[];
}

export interface ApiPlanIssue {
  code: string;
  severity: string;
  entity_id?: string;
  entity?: string;
  message: string;
}

export interface ApiWorkPlanStructure {
  budget_id: number;
  budget_status: ApiBudgetStatus;
  quantity_source: ApiQuantitySource;
  ner: string | null;
  groups: ApiBudgetServiceGroup[];
  services: ApiWorkPlanStructureService[];
  /** Serviços do orçamento cuja quantidade (soma dos planos) mudou. */
  budget_quantities_changed?: number[];
}

export interface ApiBudgetWorkPlans extends ApiWorkPlanStructure {
  plans: ApiWorkPlanSummary[];
}

export interface ApiWorkPlanDetail extends ApiWorkPlanStructure {
  plan: ApiWorkPlanSummary & { measurements: ApiWorkPlanMeasurement[] };
  issues: ApiPlanIssue[];
}

export interface ApiWorkPlanInput {
  name?: string;
  start_date?: string;
  end_date?: string;
  mode?: ApiWorkPlanMode;
  source_plan_id?: number | null;
}

export interface ApiWorkPlanMeasurementInput {
  service_id: number;
  remove?: boolean;
  quantity_mode?: ApiQuantityMode;
  inventory_quantity?: string;
  inventory_unit?: string;
  effort_source?: ApiEffortSource;
  effort_level?: string;
  effort_unit?: string;
  direct_quantity?: string;
  justification?: string;
  /** {"<id da composição>": "texto"}; texto vazio retira. */
  composition_justifications?: Record<string, string>;
}


/* 13, passo 1: valores de insumo do orçamento. */

export type ApiInputGroup = 'MA' | 'MO' | 'EQ';
export type ApiInputClassification = '' | 'PR' | 'IM';

export interface ApiBudgetInputValueInput {
  code: string;
  group: ApiInputGroup;
  classification?: ApiInputClassification;
  value: string;
  description?: string;
  unit?: string;
  justification?: string;
}

export interface ApiBudgetInputValue {
  id: number;
  budget_id: number;
  code: string;
  group: ApiInputGroup;
  classification: ApiInputClassification;
  description: string;
  unit: string;
  value: string;
  sicro_value: string | null;
  difference_percent: string | null;
  source: 'MANUAL' | 'QUOTATION';
  budget_quotation_id: number | null;
  justification: string;
  updated_by_user_id: number | null;
  created_at: string;
  updated_at: string;
}

/** Cotações: grupo do item do SICRO substituído (AX: atividade auxiliar). */
export type ApiSubstitutionGroup = 'EQ' | 'MA' | 'MO' | 'AX';

/** ASPHALT: preço recalculado pela tela de materiais asfálticos a cada cálculo. */
export type ApiSubstitutionSource = 'QUOTATION' | 'ASPHALT';

/** Insumo novo que substitui um item do SICRO em todo o orçamento. */
export interface ApiInputSubstitution {
  id: number;
  budget_id: number;
  group: ApiSubstitutionGroup;
  source?: ApiSubstitutionSource;
  sicro_code: string;
  sicro_description: string;
  sicro_unit: string;
  code: string;
  description: string;
  value: string | null;
  productive_value: string | null;
  unproductive_value: string | null;
  supplier: string;
  quoted_at: string | null;
  source_document: string;
  justification: string;
  updated_by_user_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ApiInputSubstitutions {
  budget_id: number;
  budget_status: string;
  results: ApiInputSubstitution[];
}

export interface ApiInputSubstitutionChanges {
  /** Vazio: o budget-engine gera (CT-EQ-001...). */
  code?: string;
  description?: string;
  value?: string | null;
  productive_value?: string | null;
  unproductive_value?: string | null;
  supplier?: string;
  quoted_at?: string | null;
  source_document?: string;
  justification?: string;
}

export interface ApiInputSubstitutionInput extends ApiInputSubstitutionChanges {
  group: ApiSubstitutionGroup;
  source?: ApiSubstitutionSource;
  sicro_code: string;
  sicro_description?: string;
  sicro_unit?: string;
  description: string;
}

export interface ApiBudgetInputValues {
  budget_id: number;
  budget_status: string;
  results: ApiBudgetInputValue[];
  /** 13, passo 3: cópias do SICRO feitas na finalização (fora de results). */
  finalization_copies?: number;
}


/* 13, passo 2: estruturas de composição do orçamento. */

export type ApiStructureGroup = 'EQ' | 'MO' | 'MA' | 'AX' | 'TF' | 'LN' | 'RP' | 'PV' | 'FO';
export type ApiStructureItemStatus = 'UNCHANGED' | 'CHANGED' | 'ADDED';

export interface ApiStructureItemInput {
  input_group: ApiStructureGroup;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string | null;
  /** Transporte (LN, RP, PV, FO): item transportado (material ou produto de auxiliar). */
  proprietary_item?: string;
}

export interface ApiStructureItem extends ApiStructureItemInput {
  id: number;
  sicro_quantity: string | null;
  sicro_input_use: string | null;
  status: ApiStructureItemStatus;
}

export interface ApiRemovedStructureItem {
  input_group: ApiStructureGroup;
  code: string;
  description: string;
  unit: string;
  sicro_quantity: string;
}

export interface ApiCompositionStructureSummary {
  id: number;
  budget_id: number;
  code: string;
  reference_base_date: string;
  description: string;
  unit: string;
  production: string;
  fic: string;
  sicro_production: string;
  sicro_fic: string;
  changed: boolean;
  changed_items: number;
  justification: string;
  updated_by_user_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ApiCompositionStructure extends ApiCompositionStructureSummary {
  budget_status: string;
  used_by_services: string[];
  items: ApiStructureItem[];
  removed: ApiRemovedStructureItem[];
}

export interface ApiCompositionStructures {
  budget_id: number;
  budget_status: string;
  results: ApiCompositionStructureSummary[];
  /** 13, passo 3: cópias do SICRO feitas na finalização (fora de results). */
  finalization_copies?: number;
}

export interface ApiCompositionStructureUpdate {
  production?: string;
  fic?: string;
  justification?: string;
  items?: ApiStructureItemInput[];
}


// ==========================================================
// ITENS PRÓPRIOS (UC-19): fora do SICRO, preço por projeto
// ==========================================================

export type ApiOwnItemKind = 'MA' | 'EQ' | 'MO' | 'CO';

export interface ApiOwnItem {
  id: number;
  kind: ApiOwnItemKind;
  kind_label: string;
  code: string;
  description: string;
  unit: string;
  /** Material: t por unidade (transportes). */
  unit_mass: string | null;
  active: boolean;
  /** Nulo: item pessoal do dono. */
  team_id: number | null;
  owner_user_id: number | null;
  /** Tem preço em algum projeto ou é usado em estrutura: não muda o código nem é excluído. */
  in_use: boolean;
  updated_at: string;
}

export interface ApiOwnItemInput {
  kind?: ApiOwnItemKind;
  code?: string;
  description?: string;
  unit?: string;
  unit_mass?: string | null;
  team_id?: number | null;
  active?: boolean;
}

export interface ApiOwnItemPrice {
  price_date: string;
  /** Nulo: IGP-DI. */
  adjustment_index_id: number | null;
  value: string | null;
  productive_value: string | null;
  unproductive_value: string | null;
  source: string;
  updated_at: string;
}

export interface ApiOwnItemWithPrice extends ApiOwnItem {
  price: ApiOwnItemPrice | null;
}

export interface ApiProjectOwnItemPrices {
  project_id: number;
  team_id: number | null;
  items: ApiOwnItemWithPrice[];
}

export interface ApiOwnItemPriceInput {
  price_date: string;
  adjustment_index_id: number | null;
  value?: string | null;
  productive_value?: string | null;
  unproductive_value?: string | null;
  source?: string;
}

/** Item da composição própria (UC-19, passo 2): mesmo formato do 13.2. */
export interface ApiOwnCompositionItem {
  input_group: string;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string | null;
  proprietary_item?: string;
  /** Item próprio do domínio (descrição e unidade vêm do cadastro). */
  own?: boolean;
}

export interface ApiOwnCompositionStructure extends ApiOwnItem {
  production: string | null;
  fic: string | null;
  composition_group: string;
  items: ApiOwnCompositionItem[];
}

export interface ApiOwnCompositionInput {
  production: string;
  fic: string;
  composition_group: string;
  items: Omit<ApiOwnCompositionItem, 'own'>[];
}

// ==========================================================
// RELATÓRIOS (planilha XLSX)
// ==========================================================

export type ApiReportStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

export interface ApiBudgetReport {
  id: number;
  budget_id: number;
  format: 'XLSX';
  sections: string[];
  status: ApiReportStatus;
  status_label: string;
  /** Etapa atual ("Composições: 12 de 40") ou o motivo da falha. */
  progress: string;
  /** Avisos da geração (seção que não saiu, composição que não calculou). */
  messages: string[];
  filename: string;
  size: number;
  composition_count: number;
  created_by_user_id: number | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface ApiReportSection {
  code: string;
  label: string;
}

export interface ApiBudgetReports {
  budget_id: number;
  sections: ApiReportSection[];
  reports: ApiBudgetReport[];
}

export interface ApiReportFile {
  filename: string;
  content_type: string;
  size: number;
  content_base64: string;
}
