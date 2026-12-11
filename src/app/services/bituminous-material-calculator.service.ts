import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import {
  BituminousMaterial,
  BituminousOrigin
} from '../models/bituminous-material.models';

import {
  integrationUrl
} from '../core/api/api-url';

/*
 * Operações previstas no budget-engine (UC-08). Ainda não há
 * backend para elas: a tela continua sem dados até lá.
 */
const MATERIALS_URL =
  integrationUrl('budget-engine', 'listar-materiais-asfalticos');

const MATERIAL_URL =
  integrationUrl('budget-engine', 'consultar-material-asfaltico');

const CALCULATION_URL =
  integrationUrl('budget-engine', 'calcular-material-asfaltico');

@Injectable({
  providedIn: 'root'
})
export class BituminousMaterialCalculatorService {

  constructor(
    private readonly http: HttpClient
  ) {}

  getMaterials(): Observable<BituminousMaterial[]> {
    return this.http.get<BituminousMaterial[]>(
      MATERIALS_URL
    );
  }

  getMaterial(
    code: string
  ): Observable<BituminousMaterial> {
    const params = new HttpParams()
      .set('code', code);

    return this.http.get<BituminousMaterial>(
      MATERIAL_URL,
      { params }
    );
  }

  calculate(
    origin: BituminousOrigin
  ): Observable<BituminousOrigin> {
    return this.http.post<BituminousOrigin>(
      CALCULATION_URL,
      origin
    );
  }
}