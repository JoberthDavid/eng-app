export type AbcClass =
  | 'A'
  | 'B'
  | 'C';


export type AbcTab =
  | 'COMPOSITIONS'
  | 'MATERIALS'
  | 'EQUIPMENT'
  | 'LABOR';


export interface AbcSummary {

  totalCost: string;

  itemCount: string;

  /*
   * Estes campos são opcionais porque os relatórios de
   * materiais, equipamentos e mão de obra fornecidos como
   * referência não apresentam explicitamente as quantidades
   * por classe A/B/C.
   *
   * O backend poderá fornecê-las posteriormente.
   */
  classACount?: string;

  classBCount?: string;

  classCCount?: string;

  classAParticipation?: string;

  classBParticipation?: string;

  classCParticipation?: string;
}


// ============================================================
// COMPOSIÇÕES
// ============================================================

export interface AbcCompositionItem {

  order: number;

  code: string;

  description: string;

  unit: string;

  referenceDate: string;

  /** Soma de quantidade do serviço × fator. */
  quantity: string;

  unitCost: string;

  totalCost: string;

  totalPrice: string;

  participation: string;

  accumulatedParticipation: string;

  classification: AbcClass;

  services: string;

  /** Valores numéricos (0 a 100) para o gráfico. */
  participationValue: number;

  accumulatedValue: number;
}


export interface AbcCompositionResult {

  budgetId: string;

  referenceDate: string;

  totalCost: string;

  compositionCount: string;

  classACount: string;

  classBCount: string;

  classCCount: string;

  classAParticipation: string;

  classBParticipation: string;

  classCParticipation: string;

  /** Ex.: "A até 80 %, B até 95 %". */
  limits: string;

  aLimit: number;

  bLimit: number;

  items: AbcCompositionItem[];
}


/** Resposta da tela: sem curva, as mensagens do cálculo dizem por quê. */
export interface AbcCompositionLoad {

  result: AbcCompositionResult | null;

  issues: string[];
}


// ============================================================
// INSUMOS (materiais, equipamentos e mão de obra)
// ============================================================

export type AbcInputGroup = 'MA' | 'MO' | 'EQ';


export interface AbcInputItem {

  order: number;

  code: string;

  description: string;

  unit: string;

  /** Soma no orçamento; equipamento: horas produtivas + improdutivas. */
  quantity: string;

  /** Preço de material e mão de obra; '—' no equipamento. */
  unitPrice: string;

  /** Só equipamento. */
  productiveQuantity: string;

  unproductiveQuantity: string;

  productivePrice: string;

  unproductivePrice: string;

  totalCost: string;

  participation: string;

  accumulatedParticipation: string;

  classification: AbcClass;

  /** Composições do orçamento onde o insumo aparece. */
  compositions: string;

  /** Valores numéricos (0 a 100) para o gráfico. */
  participationValue: number;

  accumulatedValue: number;
}


export interface AbcInputGroupResult {

  group: AbcInputGroup;

  summary: Required<AbcSummary>;

  items: AbcInputItem[];
}


export interface AbcInputsResult {

  referenceDate: string;

  /** Ex.: "A até 80 %, B até 95 % do custo acumulado". */
  limits: string;

  aLimit: number;

  bLimit: number;

  /** Conciliação com o custo direto do orçamento. */
  compositionsCost: string;

  inputsCost: string;

  ficCost: string;

  rounding: string;

  /** Composições que mais pesam na diferença, já formatadas. */
  roundingByComposition: { code: string; value: string }[];

  groups: Record<AbcInputGroup, AbcInputGroupResult>;
}


/** Resposta da tela: sem curva, as mensagens do cálculo dizem por quê. */
/** De onde veio a valorização das composições do orçamento. */
export interface AbcInputsCache {

  /** Composições lidas do cache. */
  hits: number;

  /** Composições calculadas agora no composition-engine. */
  misses: number;

  /** O usuário pediu para recalcular tudo. */
  refreshed: boolean;
}


export interface AbcInputsLoad {

  result: AbcInputsResult | null;

  issues: string[];

  cache: AbcInputsCache | null;
}


/** O que o gráfico de Pareto precisa de cada item (composição ou insumo). */
export interface AbcCurveItem {

  order: number;

  code: string;

  description: string;

  totalCost: string;

  participation: string;

  accumulatedParticipation: string;

  classification: AbcClass;

  participationValue: number;

  accumulatedValue: number;
}
