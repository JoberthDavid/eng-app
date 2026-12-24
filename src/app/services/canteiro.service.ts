import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { integrationUrl } from '../core/api/api-url';

export interface ApiCanteiroInstallationReference {
  id: number;
  nature: string;
  code: string;
  name: string;
  container_code: string;
  container_description: string;
  unit_area_m2: string;
  position: number;
  reference: string;
}
export interface ApiCanteiroInstallation {
  id?: number;
  catalog_installation_id: number;
  installation_code: string;
  installation_name: string;
  container_code: string;
  container_description: string;
  unit_area_m2: string | number;
  quantity: number;
  total_area_m2?: string | number;
  position: number;
}
export interface ApiCanteiro {
  id: number;
  budget_id: number;
  budget_status?: string;
  /** BUDGET (cronograma do orçamento) ou WORK_PLANS (cronogramas dos planos). */
  quantity_source?: string;
  nature: string;
  segment_length_km: string | number | null;
  /** SNV (domínios do orçamento), MANUAL ou nulo. */
  segment_length_source?: 'SNV' | 'MANUAL' | null;
  manual_segment_length_km: string | number | null;
  cp: string | number | null;
  /** MANUAL (informado) ou EXTENSION (extensão ÷ 100 km). */
  cp_source?: 'MANUAL' | 'EXTENSION' | null;
  manual_cp?: string | number | null;
  duration_months: number | null;
  covered_land_ratio: string | number;
  feat: string | number;
  k2: string | number;
  covered_area_m2: string | number;
  land_area_m2: string | number | null;
  /** n da Equação 16: vida útil do contêiner, em meses (120). */
  container_life_months?: number;
  /** Custo Médio da Construção Civil (R$/m²) da UF, informado pelo usuário. */
  cmcc?: string | number | null;
  cmcc_source?: string;
  composition?: ApiCanteiroComposition;
  installations: ApiCanteiroInstallation[];
  /** Ponto do canteiro de obras (graus): o mesmo dos asfálticos e do NER. */
  site_latitude?: string | null;
  site_longitude?: string | null;
  /** Na gravação de um ponto novo: o NER vinculado recalculado nele. */
  site_messages?: string[];
}

/** Composição própria do canteiro (Equação 16) no orçamento. */
export interface ApiCanteiroComposition {
  id: number | null;
  code: string | null;
  description: string | null;
  service_code: string | null;
  /** O que falta para criar (vazio = pode criar). */
  missing: string[];
  created?: boolean;
  messages?: string[];
}

export type CanteiroSaveBody = Pick<ApiCanteiro, 'manual_segment_length_km' | 'installations'> &
  Partial<Pick<ApiCanteiro, 'cmcc' | 'cmcc_source' | 'container_life_months' | 'manual_cp' | 'site_latitude' | 'site_longitude'>>;

const budgetOperation = (name: string): string => integrationUrl('budget-engine', name);
const pricebookOperation = (name: string): string => integrationUrl('pricebook-engine', name);

@Injectable({ providedIn: 'root' })
export class CanteiroService {
  private readonly http = inject(HttpClient);

  get(budgetId: number): Observable<ApiCanteiro> {
    return this.http.get<ApiCanteiro>(budgetOperation('consultar-canteiro'), {
      params: new HttpParams().set('budget_id', budgetId),
    });
  }

  save(budgetId: number, canteiro: CanteiroSaveBody): Observable<ApiCanteiro> {
    return this.http.put<ApiCanteiro>(
      budgetOperation('atualizar-canteiro'),
      { budget_id: budgetId, ...canteiro },
    );
  }

  /** Cria ou atualiza a composição do canteiro pela Equação 16. */
  createComposition(budgetId: number): Observable<ApiCanteiro> {
    return this.http.post<ApiCanteiro>(budgetOperation('criar-composicao-canteiro'), { budget_id: budgetId });
  }

  listInstallations(nature = 'ROAD_MAINTENANCE'): Observable<ApiCanteiroInstallationReference[]> {
    return this.http.get<{ results: ApiCanteiroInstallationReference[] }>(
      pricebookOperation('listar-instalacoes-canteiro'),
      { params: new HttpParams().set('nature', nature).set('limit', 100) },
    ).pipe(map(response => response.results));
  }
}
