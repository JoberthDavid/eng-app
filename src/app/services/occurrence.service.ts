import {
  Injectable,
  inject
} from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable
} from 'rxjs';

import {
  MaterialOccurrence,
  OccurrenceLocationFilters,
  OccurrenceSupplier,
  SupplierLocation
} from '../models/occurrence.models';
import {
  integrationUrl
} from '../core/api/api-url';



const budgetEngineUrl = (operation: string): string =>
  integrationUrl('budget-engine', operation);


@Injectable({
  providedIn: 'root'
})
export class OccurrenceService {

  private readonly http = inject(HttpClient);

  /**
   * Consulta os locais de ocorrência cadastrados.
   *
   * Operação Manifold: listar-locais
   */
  getLocations(
    filters?: OccurrenceLocationFilters
  ): Observable<SupplierLocation[]> {

    let params = new HttpParams();

    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {

        if (value !== undefined && value !== null && value !== '') {
          params = params.set(key, String(value));
        }

      });
    }

    return this.http.get<SupplierLocation[]>(
      budgetEngineUrl('listar-locais'),
      { params }
    );
  }


  /**
   * Consulta um local pelo identificador.
   *
   * Operação Manifold: consultar-local
   */
  getLocation(
    locationId: number
  ): Observable<SupplierLocation> {

    const params = new HttpParams()
      .set('location_id', locationId);

    return this.http.get<SupplierLocation>(
      budgetEngineUrl('consultar-local'),
      { params }
    );
  }


  /**
   * Consulta os fornecedores ativos.
   *
   * Operação Manifold: listar-fornecedores
   */
  getSuppliers(): Observable<OccurrenceSupplier[]> {

    return this.http.get<OccurrenceSupplier[]>(
      budgetEngineUrl('listar-fornecedores')
    );
  }


  /**
   * MOCK TEMPORÁRIO.
   *
   * Será removido na etapa de integração do componente Leaflet.
   */
  private occurrences: MaterialOccurrence[] = [

    {
      id: '1',
      name: 'Pedreira Ciplan',
      type: 'PEDREIRA',
      material: 'Brita 1',
      supplier: 'CIPLAN',
      latitude: -16.6201,
      longitude: -49.2504,
      kilometer: 'KM 35',
      distanceToProject: '32,40 km',
      transportCode: '5914359',
      source: 'MANUAL',
      active: true
    },

    {
      id: '2',
      name: 'Areal Lemos',
      type: 'AREAL',
      material: 'Areia média',
      supplier: 'AREAL LEMOS',
      latitude: -16.6802,
      longitude: -49.1601,
      kilometer: 'KM 58',
      distanceToProject: '21,70 km',
      transportCode: '5914374',
      source: 'MANUAL',
      active: true
    },

    {
      id: '3',
      name: 'Usina Asfáltica GO',
      type: 'USINA',
      material: 'CAP 50/70',
      supplier: 'USINA XYZ',
      latitude: -16.7400,
      longitude: -49.2000,
      kilometer: 'KM 80',
      distanceToProject: '45,20 km',
      transportCode: '5914389',
      source: 'MANUAL',
      active: true
    }

  ];


  /**
   * Compatibilidade temporária com o componente atual.
   */
  getAll(): MaterialOccurrence[] {
    return this.occurrences;
  }

}
