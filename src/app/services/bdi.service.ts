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
  Bdi,
  BdiCalculationQuota,
  BdiMethod,
  BdiCreateRequest,
  BdiResult,
  BdiUpdateRequest
} from '../models/bdi.model';
import {
  integrationUrl
} from '../core/api/api-url';



const budgetEngineUrl = (operation: string): string =>
  integrationUrl('budget-engine', operation);


@Injectable({
  providedIn: 'root'
})
export class BdiService {

  private readonly http = inject(HttpClient);


  /**
   * Consulta todos os BDIs cadastrados.
   */
  getBdis(): Observable<Bdi[]> {

    return this.http.get<Bdi[]>(
      budgetEngineUrl('listar-bdis')
    );

  }


  /**
   * Consulta um BDI pelo identificador.
   */
  getBdi(id: number): Observable<Bdi> {

    const params = new HttpParams()
      .set('bdi_id', id);

    return this.http.get<Bdi>(
      budgetEngineUrl('consultar-bdi'),
      { params }
    );

  }


  /**
   * Consulta os métodos de cálculo de BDI.
   */
  getBdiMethods(): Observable<BdiMethod[]> {

    return this.http.get<BdiMethod[]>(
      budgetEngineUrl('listar-metodos-bdi')
    );

  }


  /**
   * Cadastra um método de cálculo de BDI.
   */
  createBdiMethod(method: string): Observable<BdiMethod> {

    return this.http.post<BdiMethod>(
      budgetEngineUrl('criar-metodo-bdi'),
      { method }
    );

  }


  /**
   * Calcula o BDI das parcelas sem gravar (budget-engine,
   * mesma fórmula do preço do orçamento).
   */
  calculateBdi(
    quotas: BdiCalculationQuota[]
  ): Observable<BdiResult> {

    return this.http.post<BdiResult>(
      budgetEngineUrl('calcular-bdi'),
      { quotas }
    );

  }


  /**
   * Cria um BDI com suas respectivas quotas.
   */
  createBdi(
    request: BdiCreateRequest
  ): Observable<Bdi> {

    return this.http.post<Bdi>(
      budgetEngineUrl('criar-bdi'),
      request
    );

  }


  /**
   * Atualiza integralmente um BDI.
   */
  updateBdi(
    id: number,
    request: BdiUpdateRequest
  ): Observable<Bdi> {

    const params = new HttpParams()
      .set('bdi_id', id);

    return this.http.put<Bdi>(
      budgetEngineUrl('atualizar-bdi'),
      request,
      { params }
    );

  }


  /**
   * Exclui um BDI.
   */
  deleteBdi(
    id: number
  ): Observable<void> {

    const params = new HttpParams()
      .set('bdi_id', id);

    return this.http.delete<void>(
      budgetEngineUrl('excluir-bdi'),
      { params }
    );

  }

}