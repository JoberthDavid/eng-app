import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { integrationUrl } from '../core/api/api-url';

type Decimal = string | number;

export interface ApiAdministrationEquivalent {
  code: string;
  description: string;
  /** O custo já inclui o motorista: a linha do motorista sai. */
  with_driver: boolean;
  /** Tem preço no SICRO do orçamento; nulo = não foi possível conferir. */
  priced: boolean | null;
}

export interface ApiAdministrationLine {
  key: string;
  parcel: 'FIXED' | 'LINKED' | 'SAFETY' | 'VARIABLE' | 'SITE';
  parcel_label: string;
  kind: 'LABOR' | 'VEHICLE' | 'HOURS';
  reference_code: string;
  code: string;
  description: string;
  source: string;
  /** Quantidades por mês; nulas = falta algum dado. */
  reference_quantity: Decimal | null;
  quantity: Decimal | null;
  adjusted: boolean;
  justification: string;
  driver_included: boolean;
  unit: string;
  /** Quantidade na composição, em todo o prazo. */
  total: Decimal | null;
  priced: boolean | null;
  reference_priced: boolean | null;
  equivalents: ApiAdministrationEquivalent[];
}

export interface ApiAdministrationControl {
  service_id: number;
  family: string;
  conversion_factor: Decimal;
  hourly_production: Decimal | null;
  /** Equipes × mês do serviço. */
  teams?: Decimal | null;
}

export interface ApiAdministrationFamily {
  key: string;
  group: string;
  name: string;
  unit: string;
  source: string;
  /** Manejo florestal: pede a produção horária do serviço. */
  needs_production: boolean;
}

export interface ApiAdministrationService {
  id: number;
  code: string;
  description: string;
  unit: string;
  quantity: Decimal;
}

export interface ApiLocalAdministration {
  budget_id: number;
  budget_status: string;
  quantity_source: string;
  source_file_uf: string;
  monetary_base_date: string;
  duration_months: number | null;
  segment_length_km: Decimal | null;
  segment_length_source: 'SNV' | 'MANUAL' | null;
  dual_carriageway_km: Decimal;
  third_lane_km: Decimal;
  manual_lane_km: Decimal | null;
  lane_km: Decimal | null;
  linked_coefficient: Decimal | null;
  workers_source: 'ESTIMATE' | 'MANUAL';
  manual_workers: Decimal | null;
  workers_basis: 'MEAN' | 'PEAK';
  estimated_workers: Decimal | null;
  estimated_at: string | null;
  peak_workers: Decimal | null;
  laboratory_teams: Decimal;
  forestry_teams: Decimal;
  miscellaneous: Decimal;
  price_error: string;
  lines: ApiAdministrationLine[];
  controls: ApiAdministrationControl[];
  services: ApiAdministrationService[];
  families: ApiAdministrationFamily[];
  extra_options: { code: string; description: string; kind: string; priced: boolean | null }[];
  composition: {
    id: number | null;
    code: string | null;
    description: string | null;
    service_code: string | null;
    missing: string[];
    /** Nada falta além da estimativa, que a criação faz sozinha. */
    can_create: boolean;
    /** O dimensionamento mudou depois da última criação. */
    outdated: boolean;
    messages?: string[];
  };
}

export interface AdministrationSaveBody {
  dual_carriageway_km: string;
  third_lane_km: string;
  manual_lane_km: string | null;
  workers_source: 'ESTIMATE' | 'MANUAL';
  manual_workers: string | null;
  workers_basis: 'MEAN' | 'PEAK';
  adjustments: { key: string; quantity: string | null; substitute_code: string; justification: string }[];
  extras: { code: string; quantity: string; justification: string }[];
  controls: { service_id: number; family: string; conversion_factor: string; hourly_production: string | null }[];
}

const operation = (name: string): string => integrationUrl('budget-engine', name);

@Injectable({ providedIn: 'root' })
export class LocalAdministrationService {
  private readonly http = inject(HttpClient);

  get(budgetId: number): Observable<ApiLocalAdministration> {
    return this.http.get<ApiLocalAdministration>(operation('consultar-administracao-local'), {
      params: new HttpParams().set('budget_id', budgetId),
    });
  }

  save(budgetId: number, body: AdministrationSaveBody): Observable<ApiLocalAdministration> {
    return this.http.put<ApiLocalAdministration>(operation('atualizar-administracao-local'), {
      budget_id: budgetId, ...body,
    });
  }

  /** Estima a mão de obra ordinária média pelas horas do orçamento. */
  estimate(budgetId: number): Observable<ApiLocalAdministration> {
    return this.http.post<ApiLocalAdministration>(operation('estimar-mao-de-obra-administracao-local'), {
      budget_id: budgetId,
    });
  }

  createComposition(budgetId: number): Observable<ApiLocalAdministration> {
    return this.http.post<ApiLocalAdministration>(operation('criar-composicao-administracao-local'), {
      budget_id: budgetId,
    });
  }
}
