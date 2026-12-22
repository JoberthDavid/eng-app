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
  unit_area_m2: string;
  quantity: number;
  total_area_m2?: string;
  position: number;
}
export interface ApiCanteiro {
  id: number;
  budget_id: number;
  nature: string;
  segment_length_km: string | null;
  manual_segment_length_km: string | null;
  cp: string | null;
  duration_months: number | null;
  covered_land_ratio: string;
  feat: string;
  k2: string;
  covered_area_m2: string;
  land_area_m2: string;
  installations: ApiCanteiroInstallation[];
}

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

  save(budgetId: number, canteiro: Pick<ApiCanteiro, 'manual_segment_length_km' | 'installations'>): Observable<ApiCanteiro> {
    return this.http.put<ApiCanteiro>(
      budgetOperation('atualizar-canteiro'),
      { budget_id: budgetId, ...canteiro },
    );
  }

  listInstallations(nature = 'ROAD_MAINTENANCE'): Observable<ApiCanteiroInstallationReference[]> {
    return this.http.get<{ results: ApiCanteiroInstallationReference[] }>(
      pricebookOperation('listar-instalacoes-canteiro'),
      { params: new HttpParams().set('nature', nature).set('limit', 100) },
    ).pipe(map(response => response.results));
  }
}
