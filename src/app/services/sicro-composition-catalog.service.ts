import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable
} from 'rxjs';

import {
  SicroItemResponse
} from '../models/sicro.models';
import {
  integrationUrl
} from '../core/api/api-url';


@Injectable({
  providedIn: 'root'
})
export class SicroCompositionCatalogService {

  private readonly http =
    inject(HttpClient);


  /*
   * Catálogo SICRO do pricebook-engine, pelo gateway.
   */
  private readonly apiUrl =
    integrationUrl('pricebook-engine', 'buscar-itens');


  search(
    code: string = '',
    description: string = ''
  ): Observable<SicroItemResponse> {

    const params =
      new HttpParams()
        .set('source_files', '')
        .set('code', code.trim())
        .set('descriptions', description.trim())
        .set('descriptions__group', 'CO')
        .set('limit', '20')
        .set('offset', '0');

    return this.http.get<SicroItemResponse>(
      this.apiUrl,
      { params }
    );

  }


  /**
   * Busca composições por um só termo: início do código ou
   * qualquer trecho da descrição (sem diferenciar maiúsculas).
   */
  searchCompositions(
    term: string,
    limit = 15
  ): Observable<SicroItemResponse> {

    const params =
      new HttpParams()
        .set('search', term.trim())
        .set('descriptions__group', 'CO')
        .set('limit', String(limit))
        .set('offset', '0');

    return this.http.get<SicroItemResponse>(
      this.apiUrl,
      { params }
    );

  }

}