import { Injectable, inject } from '@angular/core';

import {
  HttpClient,
  HttpParams
} from '@angular/common/http';

import {
  Observable,
  map
} from 'rxjs';

import { Material } from '../models/material.model';

import { integrationUrl } from '../core/api/api-url';


export interface MaterialFilters {
  searchTerm: string;
  uf: string;
  /** Data-base (AAAA-MM-DD); vazio = todas. */
  referenceDate: string;
}

export interface MaterialPage {
  items: Material[];
  /** Total de preços que atendem aos filtros (todas as páginas). */
  total: number;
}

/** UFs e datas-base com preços de materiais carregados no pricebook. */
export interface MaterialFilterOptions {
  ufs: string[];
  /** Mais recente primeiro. */
  referenceDates: string[];
}


/* Respostas do pricebook-engine (pelo gateway). */

interface PricebookPage<T> {
  count: number;
  results: T[];
}

interface PricebookSourceFile {
  uf: string;
  data_base: string;
}

interface PricebookMonetaryValue {
  id: number;
  generic_item: string;
  description?: string;
  monetary_value: string;
  unit: string | null;
  group: string;
  source_file: PricebookSourceFile | null;
}


export const MATERIALS_PAGE_SIZE = 50;


/*
 * ============================================================
 * CATÁLOGO DE MATERIAIS SICRO (UC2)
 * ============================================================
 *
 * Preços de materiais (grupo MA) do pricebook-engine, por UF e
 * data-base. Cada linha é o preço de um material num arquivo
 * carregado; o mesmo código aparece uma vez por UF e data-base.
 */
@Injectable({
  providedIn: 'root'
})
export class MaterialService {

  private readonly http = inject(HttpClient);


  /** Arquivos de preços de materiais carregados: UFs e datas-base. */
  loadFilterOptions(): Observable<MaterialFilterOptions> {
    const params = new HttpParams()
      .set('type_file', 'MA')
      .set('limit', '1000');

    return this.http.get<PricebookPage<PricebookSourceFile>>(
      integrationUrl('pricebook-engine', 'listar-arquivos-base'),
      { params }
    ).pipe(
      map(page => ({
        ufs: unique(page.results.map(file => file.uf)).sort(),
        referenceDates: unique(page.results.map(file => file.data_base))
          .sort()
          .reverse()
      }))
    );
  }


  search(
    filters: MaterialFilters,
    offset = 0,
    limit = MATERIALS_PAGE_SIZE
  ): Observable<MaterialPage> {
    let params = new HttpParams()
      .set('group', 'MA')
      .set('limit', String(limit))
      .set('offset', String(offset));

    const term = filters.searchTerm.trim();

    if (term) {
      params = params.set('search', term);
    }

    if (filters.uf) {
      params = params.set('source_file_uf', filters.uf);
    }

    if (filters.referenceDate) {
      params = params.set('source_file', filters.referenceDate);
    }

    return this.http.get<PricebookPage<PricebookMonetaryValue>>(
      integrationUrl('pricebook-engine', 'buscar-valores-monetarios'),
      { params }
    ).pipe(
      map(page => ({
        items: page.results.map(toMaterial),
        total: page.count
      }))
    );
  }
}


function toMaterial(value: PricebookMonetaryValue): Material {
  return {
    id: value.id,
    code: value.generic_item,
    description: value.description ?? '',
    unit: value.unit ?? '',
    inputGroup: 'MA',
    uf: value.source_file?.uf ?? '',
    referenceDate: value.source_file?.data_base ?? '',
    referenceValue: value.monetary_value
  };
}


function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(value => !!value)));
}
