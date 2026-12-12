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
  integrationUrl
} from '../core/api/api-url';


export interface CompositionCatalogData {
  id: number;
  code: string;
  description: string;
  unit: string;
  fic: number;
  production: number;
}


interface CompositionCatalogApiItem {
  id: number;
  composition_group: string;
  generic_item: string;
  generic_description: string;
  unit: string;
  fic: number | string;
  production: number | string;
}


type CompositionCatalogApiResponse =
  | CompositionCatalogApiItem[]
  | {
      results: CompositionCatalogApiItem[];
    };


const CODES_PER_REQUEST = 10;


function toCatalogData(item: CompositionCatalogApiItem): CompositionCatalogData {
  return {
    id: item.id,
    code: item.generic_item,
    description: item.generic_description,
    unit: item.unit,
    fic: Number(item.fic),
    production: Number(item.production)
  };
}


@Injectable({
  providedIn: 'root'
})
export class CompositionCatalogService {

  private readonly http = inject(HttpClient);


  /**
   * Descrição e unidade de várias composições de uma data-base. A
   * resposta vem paginada (20 linhas), por isso os códigos vão em lotes.
   */
  getCompositionsByCodes(
    codes: string[],
    referenceDate: string
  ): Observable<CompositionCatalogData[]> {

    const chunks: string[][] = [];

    for (let i = 0; i < codes.length; i += CODES_PER_REQUEST) {
      chunks.push(codes.slice(i, i + CODES_PER_REQUEST));
    }

    if (!chunks.length) {
      return of([]);
    }

    return forkJoin(
      chunks.map(chunk =>
        this.http.get<CompositionCatalogApiResponse>(
          integrationUrl('pricebook-engine', 'buscar-composicoes'),
          {
            params: new HttpParams()
              .set('generic_item__code__in', chunk.join(','))
              .set('data_base', referenceDate.trim())
          }
        )
      )
    ).pipe(
      map(responses =>
        responses.flatMap(response =>
          (Array.isArray(response) ? response : response.results)
            .map(toCatalogData)
        )
      )
    );
  }


  getCompositionByCode(
    code: string,
    referenceDate: string
  ): Observable<CompositionCatalogData> {

    const params =
      new HttpParams()
        .set(
          'generic_item__code__in',
          code.trim()
        )
        .set(
          'data_base',
          referenceDate.trim()
        );


    return new Observable(
      subscriber => {

        this.http
          .get<CompositionCatalogApiResponse>(
            integrationUrl(
              'pricebook-engine',
              'buscar-composicoes'
            ),
            { params }
          )
          .subscribe({

            next: response => {

              const results =
                Array.isArray(response)
                  ? response
                  : response.results;


              const item = results[0];


              if (!item) {

                subscriber.error(
                  new Error(
                    `Composição não encontrada: ` +
                    `${code} / ${referenceDate}`
                  )
                );

                return;
              }


              subscriber.next(toCatalogData(item));

              subscriber.complete();

            },

            error: error => {

              subscriber.error(error);

            }

          });

      }

    );

  }

}