import {
  Injectable,
  inject
} from '@angular/core';

import {
  HttpClient
} from '@angular/common/http';

import {
  Observable
} from 'rxjs';

import {
  NerCalculationRequest,
  NerCalculationResponse,
  PluviometricStationResponse
} from './ner-station.models';
import {
  integrationUrl
} from '../../api/api-url';



const NER_STATIONS_URL =
  integrationUrl('pricebook-engine', 'listar-estacoes-pluviometricas');

const NER_CALCULATION_URL =
  integrationUrl('budget-engine', 'criar-calculo-ner');


@Injectable({
  providedIn: 'root'
})
export class NerStationService {

  private readonly http = inject(HttpClient);

  /**
   * Consulta o cadastro oficial de estações
   * pluviométricas (DNIT 182/2018), mantido
   * pelo Pricebook Engine.
   *
   * A comunicação ocorre exclusivamente
   * através do Manifold API.
   */
  getStations(): Observable<PluviometricStationResponse[]> {

    return this.http.get<PluviometricStationResponse[]>(
      NER_STATIONS_URL
    );

  }

  /**
   * Solicita a execução de um cálculo NER oficial.
   *
   * O Manifold autentica o usuário e encaminha
   * a solicitação ao Budget Engine.
   *
   * A seleção das estações, o cálculo e a
   * persistência são realizados no backend.
   */
  createCalculation(
    payload: NerCalculationRequest
  ): Observable<NerCalculationResponse> {

    return this.http.post<NerCalculationResponse>(
      NER_CALCULATION_URL,
      payload
    );

  }

}