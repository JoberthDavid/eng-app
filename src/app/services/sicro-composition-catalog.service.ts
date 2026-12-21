import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable,
  forkJoin,
  map,
  of
} from 'rxjs';

import {
  SicroItem,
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

  // Estrutura SICRO analítica: inclui a unidade da composição na data-base.
  private readonly compositionApiUrl =
    integrationUrl('pricebook-engine', 'buscar-composicoes');


  /** Unidade SICRO da composição na data-base de referência informada. */
  compositionUnit(code: string, referenceDate: string): Observable<string> {
    return this.http.get<{ results: Array<{ unit: string | null }> }>(
      this.compositionApiUrl,
      {
        params: new HttpParams()
          .set('generic_item__code__in', code.trim())
          .set('data_base', referenceDate),
      },
    ).pipe(map(response => response.results[0]?.unit ?? ''));
  }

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


  /**
   * Itens do catálogo pelos códigos exatos (code__in), em lotes de 50.
   * Serve para mostrar a descrição das composições de um orçamento, que
   * guarda só o código.
   */
  byCodes(codes: string[]): Observable<SicroItem[]> {
    const unique = [...new Set(codes.filter(code => !!code))].sort();

    if (unique.length === 0) {
      return of([]);
    }

    const batches: string[][] = [];

    for (let start = 0; start < unique.length; start += CODES_PER_REQUEST) {
      batches.push(unique.slice(start, start + CODES_PER_REQUEST));
    }

    return forkJoin(
      batches.map(batch =>
        this.http.get<SicroItemResponse>(this.apiUrl, {
          params: new HttpParams()
            .set('code__in', batch.join(','))
            .set('limit', String(batch.length))
            .set('offset', '0')
        })
      )
    ).pipe(
      map(responses => responses.flatMap(response => response.results))
    );
  }
}


const CODES_PER_REQUEST = 50;


/**
 * Descrição de um item do SICRO para a data-base de referência: a do
 * grupo CO (composição) publicada naquela data-base; sem ela, a do grupo
 * CO mais recente; sem CO, a mais recente de qualquer grupo.
 */
export function sicroDescription(item: SicroItem, referenceDate?: string | null): string {
  const latest = (dates: string[]) => [...dates].sort().at(-1) ?? '';
  const byRecency = [...item.descriptions].sort(
    (a, b) => latest(b.source_files).localeCompare(latest(a.source_files))
  );
  const compositions = byRecency.filter(description => description.group === 'CO');
  const candidates = compositions.length ? compositions : byRecency;

  const exact = referenceDate
    ? candidates.find(description => description.source_files.includes(referenceDate))
    : undefined;

  return (exact ?? candidates[0])?.description ?? '';
}
