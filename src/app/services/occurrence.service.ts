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
  OccurrenceLocationFilters,
  OccurrenceNature,
  OccurrenceSupplier,
  OccurrenceSupplierInput,
  SupplierLocation,
  SupplierLocationInput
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
   * Naturezas ativas dos locais (pedreira, areal, usina...).
   *
   * Operação Manifold: listar-naturezas
   */
  getNatures(): Observable<OccurrenceNature[]> {
    return this.http.get<OccurrenceNature[]>(budgetEngineUrl('listar-naturezas'));
  }


  // ==========================================================
  // CADASTRO (UC15)
  // ==========================================================

  createSupplier(input: OccurrenceSupplierInput): Observable<OccurrenceSupplier> {
    return this.http.post<OccurrenceSupplier>(budgetEngineUrl('criar-fornecedor'), input);
  }

  updateSupplier(
    supplierId: number,
    input: Partial<OccurrenceSupplierInput>
  ): Observable<OccurrenceSupplier> {
    return this.http.patch<OccurrenceSupplier>(
      budgetEngineUrl('atualizar-fornecedor'),
      { supplier_id: supplierId, ...input }
    );
  }

  /** Desativa: cotações e rotas antigas continuam apontando para ele. */
  deactivateSupplier(supplierId: number): Observable<void> {
    return this.http.delete<void>(budgetEngineUrl('desativar-fornecedor'), {
      params: new HttpParams().set('supplier_id', supplierId),
    });
  }

  createLocation(input: SupplierLocationInput): Observable<SupplierLocation> {
    return this.http.post<SupplierLocation>(budgetEngineUrl('criar-local'), input);
  }

  updateLocation(
    locationId: number,
    input: Partial<SupplierLocationInput>
  ): Observable<SupplierLocation> {
    return this.http.patch<SupplierLocation>(
      budgetEngineUrl('atualizar-local'),
      { location_id: locationId, ...input }
    );
  }

  deactivateLocation(locationId: number): Observable<void> {
    return this.http.delete<void>(budgetEngineUrl('desativar-local'), {
      params: new HttpParams().set('location_id', locationId),
    });
  }

}
