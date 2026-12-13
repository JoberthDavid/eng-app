/*
 * Cotação de materiais (UC8).
 *
 * O budget-engine guarda as cotações dos fornecedores e a pesquisa de
 * preços de cada orçamento, e compara o preço cotado com o preço SICRO
 * (pricebook). A tela só formata: nenhum cálculo é feito aqui.
 */


// ============================================================
// API (budget-engine, pelo gateway)
// ============================================================

export type QuotationStatus = 'DRAFT' | 'VALID' | 'EXPIRED' | 'CANCELLED';


export interface ApiSicroComparison {
  uf: string;
  data_base: string;
  unit: string;
  unit_price: string;
  /** false quando a unidade da cotação difere da unidade SICRO. */
  comparable: boolean;
  /** Preço reajustado − SICRO; nulo sem reajuste. */
  difference: string | null;
  difference_percent: string | null;
}


export interface ApiIndexRef {
  id: number;
  /** Ex.: "IGP-DI (08/1994 = 100)". */
  name: string;
}


/**
 * Conversão de unidades: a base é a unidade do SICRO. converted_unit_price
 * = unit_price × factor (unidades cotadas por unidade do SICRO).
 */
export interface ApiUnitConversion {
  factor: string;
  from_unit: string;
  to_unit: string;
  converted_unit_price: string;
}


/** Reajuste do preço cotado até a data-base: preço × I(data-base) / I(cotação). */
export interface ApiAdjustment {
  index_id: number;
  index_name: string;
  quotation_month: string;
  target_month: string;
  quotation_index: string | null;
  target_index: string | null;
  factor: string | null;
  adjusted_unit_price: string | null;
  /** Por que não houve reajuste (índice não publicado etc.). */
  error: string | null;
}


export interface ApiQuotation {
  id: number;
  material: { id: number; code: string; description: string; unit: string };
  supplier: { id: number; name: string; cnpj: string };
  supplier_location: { id: number; name: string; municipality: string; state: string };
  quoted_at: string;
  valid_until: string | null;
  is_expired: boolean;
  unit_price: string;
  unit: string;
  status: QuotationStatus;
  source_document: string;
  notes: string;
  in_use: boolean;
  adjustment_index: ApiIndexRef | null;
  unit_conversion: ApiUnitConversion | null;
  adjustment: ApiAdjustment | null;
  sicro: ApiSicroComparison | null;
}


export interface ApiQuotationList {
  compare: { uf: string; data_base: string } | null;
  sicro_error: string | null;
  adjustment_error: string | null;
  results: ApiQuotation[];
}


export interface ApiBudgetQuotation {
  id: number;
  quotation_id: number;
  material_code: string;
  material_description: string;
  supplier_name: string;
  supplier_cnpj: string;
  location_name: string;
  municipality: string;
  state: string;
  quoted_at: string;
  valid_until: string | null;
  unit_price: string;
  unit: string;
  source_document: string;
  notes: string;
  associated_at: string;
  adjustment_index: ApiIndexRef | null;
  unit_conversion: ApiUnitConversion | null;
  adjustment: ApiAdjustment | null;
  sicro: ApiSicroComparison | null;
  /** Frete até a obra (UC 8b). */
  transport?: ApiQuotationTransport;
}


export type TransportVia = 'LN' | 'RP' | 'PV' | 'FO';

export type ViaKm = Record<TransportVia, string>;


/** Frete da cotação até a obra, calculado pelo budget-engine (UC 8b). */
export interface ApiQuotationTransport {
  /** Destino e km gravados na cotação (zeros: sem km próprios). */
  destination: string;
  km: ViaKm;
  /** QUOTATION: km da cotação; BUDGET: rota do orçamento; null: sem rota. */
  source: 'QUOTATION' | 'BUDGET' | null;
  applied?: { destination: string; km: ViaKm };
  suggestion?: { origin: string; destination: string; km: ViaKm; services: number } | null;
  mass_per_unit?: string | null;
  mass_data_base?: string | null;
  mass_substituted?: boolean;
  lines?: {
    via: TransportVia;
    km: string;
    transport_code: string;
    transport_description: string;
    /** R$ por t·km. */
    unit_cost: string;
    cost_per_ton: string;
  }[];
  cost_per_ton?: string | null;
  cost_per_unit?: string | null;
  delivered_unit_price?: string | null;
  error?: string | null;
}


export interface ApiBudgetQuotationList {
  budget_id: number;
  budget_status: string;
  compare: { uf: string; data_base: string };
  sicro_error: string | null;
  adjustment_error: string | null;
  transport_error?: string | null;
  results: ApiBudgetQuotation[];
}


export interface QuotationInput {
  supplier_location_id: number;
  material_code: string;
  quoted_at: string;
  valid_until: string | null;
  unit_price: string;
  unit?: string;
  source_document: string;
  notes: string;
  /** Série do reajuste; sem ela, o backend usa o IGP-DI. */
  adjustment_index_id?: number | null;
  /** Unidades cotadas por unidade do SICRO; sem ele, 1. */
  unit_conversion_factor?: string | null;
}


/** Série dos índices de reajustamento (pricebook-engine). */
export interface ApiIndexSeries {
  id: number;
  name: string;
  base_date: string;
  discontinued_after: string | null;
}


// ============================================================
// TELA
// ============================================================

export interface SicroComparisonView {
  /** Ex.: "DF · 07/2023". */
  reference: string;
  price: string;
  unit: string;
  comparable: boolean;
  /** Ex.: "+10,00%"; vazio quando não comparável. */
  percent: string;
  difference: string;
  /** above: reajustado acima do SICRO; below: abaixo; equal. */
  direction: 'above' | 'below' | 'equal' | null;
}


export interface UnitConversionView {
  /** Ex.: "1,500000". */
  factor: string;
  /** Ex.: "1 m³ = 1,5 t". */
  equivalence: string;
  /** Ex.: "R$ 165,00 /m³". */
  convertedPrice: string;
  toUnit: string;
}


export interface AdjustmentView {
  /** Ex.: "IGP-DI". */
  index: string;
  /** Ex.: "05/2024 → 07/2023". */
  months: string;
  /** Ex.: "1.112,260 → 1.082,105"; vazio sem os dois índices. */
  indexes: string;
  factor: string;
  adjustedPrice: string;
  error: string;
}


export interface QuotationRow {
  id: number;
  materialCode: string;
  materialDescription: string;
  supplier: string;
  location: string;
  quotedAt: string;
  validUntil: string;
  expired: boolean;
  price: string;
  unit: string;
  status: QuotationStatus;
  statusLabel: string;
  sourceDocument: string;
  notes: string;
  inUse: boolean;
  /** Ex.: "IGP-DI (08/1994 = 100)". */
  indexName: string;
  conversion: UnitConversionView | null;
  adjustment: AdjustmentView | null;
  sicro: SicroComparisonView | null;
}


export interface QuotationList {
  /** Ex.: "DF · 07/2023", ou vazio sem comparação. */
  reference: string;
  sicroError: string;
  adjustmentError: string;
  rows: QuotationRow[];
}


/** Frete até a obra na tela. */
export interface FreightView {
  destination: string;
  /** Ex.: "km da cotação", "rota do orçamento", ou vazio sem rota. */
  sourceLabel: string;
  /** Ex.: "PV 50 km · LN 10 km". */
  route: string;
  /** Ex.: "R$ 105,00"; vazio sem frete. */
  costPerUnit: string;
  /** Detalhe: massa e custo de cada trecho. */
  detail: string;
  /** Preço posto na obra; vazio sem ele. */
  delivered: string;
  error: string;
  /** Km gravados na cotação, para o editor. */
  km: ViaKm;
  /** Rota do orçamento para o material, para "Usar rota do orçamento". */
  suggestion: { label: string; destination: string; km: ViaKm } | null;
}


export interface BudgetQuotationRow {
  id: number;
  quotationId: number;
  materialCode: string;
  materialDescription: string;
  supplier: string;
  location: string;
  quotedAt: string;
  price: string;
  unit: string;
  sourceDocument: string;
  notes: string;
  indexName: string;
  conversion: UnitConversionView | null;
  adjustment: AdjustmentView | null;
  sicro: SicroComparisonView | null;
  freight: FreightView;
}


export interface BudgetQuotationList {
  budgetId: number;
  finalized: boolean;
  uf: string;
  /** AAAA-MM-DD. */
  dataBase: string;
  reference: string;
  sicroError: string;
  adjustmentError: string;
  transportError: string;
  rows: BudgetQuotationRow[];
}


/** Série para o formulário. */
export interface IndexSeriesOption {
  id: number;
  /** Ex.: "IGP-DI (08/1994 = 100)". */
  label: string;
  isDefault: boolean;
}


/** Resposta de buscar-massas-unitarias (pricebook-engine). */
export interface ApiUnitMassList {
  mass_unit: string;
  results: {
    code: string;
    unit: string;
    mass_per_unit: string;
    compositions: number;
    /** Composições com quantidades grandes o bastante para votar. */
    precise: number;
    agreeing: number;
    consistent: boolean;
    /** Data-base do analítico usado (um por data-base, para todas as UFs). */
    data_base: string;
    /** O material não estava no analítico da data-base pedida. */
    substituted: boolean;
  }[];
}


/** Massa por unidade de um material no SICRO, para sugerir a conversão. */
export interface UnitMassSuggestion {
  code: string;
  /** Unidade do SICRO, ex.: "m³". */
  unit: string;
  /** Toneladas por unidade do SICRO. */
  tonsPerUnit: number;
  consistent: boolean;
  /** Composições que sustentam o valor (as precisas). */
  compositions: number;
  agreeing: number;
  /** Ex.: "analítico SICRO 07/2023". */
  source: string;
  substituted: boolean;
}


/** Local de fornecimento para o formulário. */
export interface QuotationLocationOption {
  id: number;
  /** Ex.: "Areal Lemos — Porto de areia (Goiânia/GO)". */
  label: string;
}
