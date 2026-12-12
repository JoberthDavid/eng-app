export interface BdiMethod {
  id: number;
  method: string;
}

export interface BdiQuota {
  id: number;
  group: string;
  description: string;
  percentage: number;
  variable: string;
  base: 'CD' | 'PV';
}

export interface Bdi {
  id: number;
  name: string;
  slug: string;
  method: BdiMethod;
  observation: string;
  quotas: BdiQuota[];
  /** Calculado pelo budget-engine; null se as parcelas não formam um BDI. */
  result?: BdiResult | null;
  result_error?: string | null;
}

/**
 * Resultado do cálculo do BDI (budget-engine). Decimais em texto;
 * percentuais em % (8 = 8 %).
 */
export interface BdiResult {
  /** Preço de venda / custo direto: preço com BDI = custo × fator. */
  pv_over_cd: string;
  bdi_over_cd: string;
  bdi_over_pv: string;
  quotas: {
    id: number | null;
    group: string;
    description: string;
    parameter: string;
    pv_percent: string;
    cd_percent: string;
  }[];
  groups: { group: string; pv_percent: string; cd_percent: string }[];
  total_pv_percent: string;
  total_cd_percent: string;
}

/** Parcela enviada ao cálculo sem gravar (calcular-bdi). */
export interface BdiCalculationQuota {
  id?: number | null;
  group: string;
  description: string;
  percentage: string;
}

export interface BdiRow {
  id: number;
  group: string;
  description: string;
  variable: string;
  base: 'CD' | 'PV';
  parameter: number;
  pvPercent: number;
  cdPercent: number;
}

export interface BdiGroupTotal {
  group: string;
  pvPercent: number;
  cdPercent: number;
}

export interface BdiQuotaInput {
  group: string;
  description: string;
  percentage: number;
  variable: string;
  base: 'CD' | 'PV';
}

export interface BdiCreateRequest {
  name: string;
  slug: string;
  method_id: number;
  observation?: string;
  quotas: BdiQuotaInput[];
}

export type BdiUpdateRequest = BdiCreateRequest;