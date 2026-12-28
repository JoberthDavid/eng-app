/*
 * Cronograma físico-financeiro (UC6).
 *
 * O budget-engine guarda o prazo, o mês de início e o percentual de cada
 * serviço por mês, e calcula os valores sobre o preço com BDI. A tela só
 * formata e edita os percentuais; nenhum valor em reais é calculado aqui.
 */

export type TimelineView = 'PERCENTUAL' | 'FINANCEIRO';

export type TimelineBudgetStatus = 'DRAFT' | 'ACTIVE' | 'FINALIZED';

export interface TimelineMonth {
  /** 1 = mês de início. */
  number: number;
  /** "JAN/27" */
  label: string;
  year: string;
}

export interface TimelineRow {
  serviceId: number;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  /** Preço com BDI formatado; null se o cálculo falhou. */
  totalValue: string | null;
  /** Percentuais de 0 a 100, um por mês. */
  percentages: number[];
  /** Valores mensais formatados; null se o cálculo falhou. */
  values: string[] | null;
  defaultDistribution: boolean;
}

export interface TimelineTotals {
  totalValue: string;
  monthlyAverage: string;
  monthlyValues: string[];
  monthlyPercentages: number[];
  accumulatedValues: string[];
  accumulatedPercentages: number[];
}

export interface TimelineSchedule {
  durationMonths: number;
  /** "AAAA-MM", para o campo de mês. */
  startMonth: string;
  /** "MM/AAAA" */
  startLabel: string;
  months: TimelineMonth[];
  rows: TimelineRow[];
  /** null quando o cálculo do orçamento falhou. */
  totals: TimelineTotals | null;
}

export interface TimelineData {
  budgetId: number;
  status: TimelineBudgetStatus;
  /** "MM/AAAA" */
  monetaryBaseDate: string;
  /** null quando o orçamento ainda não tem cronograma. */
  schedule: TimelineSchedule | null;
  /** Mensagens das issues do cálculo, críticas primeiro. */
  issues: TimelineIssue[];
  /** Cronograma de um plano de trabalho (UC12); null no do orçamento. */
  plan: TimelinePlan | null;
  /**
   * UC12: com as quantidades pela soma dos planos, o cronograma do
   * orçamento é a soma dos cronogramas dos planos (somente leitura).
   */
  aggregated: boolean;
  /**
   * Quantidades digitadas e sem cronograma próprio: os meses e percentuais
   * dos planos sobre os valores do orçamento (somente leitura).
   */
  plansCalendar: boolean;
  /** Planos que compõem a soma. */
  plans: TimelinePlanSummary[];
}

export interface TimelinePlan {
  id: number;
  name: string;
  /** "DD/MM/AAAA a DD/MM/AAAA" */
  period: string;
}

export interface TimelinePlanSummary {
  id: number;
  name: string;
  /** "MM/AAAA"; null sem cronograma. */
  startLabel: string | null;
  durationMonths: number | null;
  totalValue: string | null;
}

/** Cronograma do orçamento, ou o de um plano de trabalho (UC12). */
export interface TimelineTarget {
  budgetId: number;
  planId?: number | null;
}

export interface TimelineIssue {
  severity: string;
  message: string;
}

export interface TimelineConfiguration {
  durationMonths: number;
  /** "AAAA-MM" */
  startMonth: string;
}
