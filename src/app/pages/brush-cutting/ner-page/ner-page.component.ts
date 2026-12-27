import {
  Component,
  OnDestroy,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { CommonModule } from '@angular/common';

import { FormsModule } from '@angular/forms';

import { ActivatedRoute } from '@angular/router';

import { Subscription, finalize } from 'rxjs';

import { NerStationService } from '../../../core/integrations/ner/ner-station.service';

import { ProjectService } from '../../../services/project.service';

import { BudgetNer } from '../../../models/budget.model';

import { apiErrorMessage } from '../../../core/api/api-error';

import {
  NerCalculationRequest,
  NerCalculationResponse,
  NerCalculationStation,
} from '../../../core/integrations/ner/ner-station.models';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { formatNumber } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';
import { BudgetSiteMapComponent } from '../../../components/site-map/budget-site-map.component';
import { SitePoint } from '../../../components/site-map/site-map.component';
import { IconComponent } from '../../../components/icon/icon.component';

@Component({
  selector: 'app-ner-page',
  imports: [IconComponent, CommonModule, FormsModule, BudgetSiteMapComponent],
  templateUrl: './ner-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ner-page.component.scss',
})
export class NerPageComponent implements OnInit, OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly nerStationService = inject(NerStationService);

  private readonly projectService = inject(ProjectService);

  private readonly dialog = inject(ConfirmDialogService);

  /**
   * Orçamento de origem (query param `orcamento`). Com ele, a tela
   * oferece "Usar no orçamento", que vincula o cálculo e volta ao
   * orçamento, como na tela de BDI.
   */
  readonly returnBudgetId: string | null =
    inject(ActivatedRoute).snapshot.queryParamMap.get('orcamento');

  isLinking = false;

  linkError: string | null = null;

  /** NER vinculado ao orçamento de origem (null: nenhum). */
  linkedNer: BudgetNer | null = null;

  budgetFinalized = false;

  /** Calcular: grupo com permissão (o gateway confere de novo). */
  get canCalculate(): boolean {
    return this.auth.allows('budget-engine/criar-calculo-ner');
  }

  /** Vincular ou desvincular: orçamento não finalizado e grupo com permissão (o Revisor só lê). */
  get canLink(): boolean {
    return (
      !this.budgetFinalized &&
      this.auth.allows('budget-engine/vincular-ner-orcamento')
    );
  }

  isUnlinking = false;

  linkNotice: string | null = null;

  /** Orçamento de origem, para o mapa do canteiro (estações e origens). */
  readonly mapBudgetId: number | null = this.returnBudgetId ? Number(this.returnBudgetId) : null;

  /*
   * CONTROLE DA REQUISIÇÃO
   */

  private calculationSubscription?: Subscription;

  isCalculating = false;

  calculationError: string | null = null;

  /*
   * PONTO DE CÁLCULO
   */

  latitude: number | null = null;

  longitude: number | null = null;

  /*
   * PARÂMETROS NORMATIVOS
   */

  stationCount = 5;

  adjustment = 0;

  readonly stationCountOptions = [2, 3, 4, 5];

  /*
   * RESULTADO OFICIAL
   */

  calculationResult: NerCalculationResponse | null = null;

  stations: NerCalculationStation[] = [];

  /*
   * CICLO DE VIDA
   */

  ngOnInit(): void {
    const budgetId = this.returnBudgetId;

    if (!budgetId) {
      return;
    }

    this.projectService.loadBudget(budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => {
        this.linkedNer = budget.ner ?? null;
        this.budgetFinalized = budget.status === 'FINALIZED';

        if (this.linkedNer?.calculation) {
          this.applyCalculationResponse(this.linkedNer.calculation);
        } else if (budget.site) {
          // Sem NER: começa no ponto do canteiro de obras do orçamento.
          this.latitude = budget.site.latitude;
          this.longitude = budget.site.longitude;
        }
      },
      error: (error: unknown) => {
        this.linkError = apiErrorMessage(error);
      },
    });
  }

  ngOnDestroy(): void {
    this.calculationSubscription?.unsubscribe();
  }

  /** Clique no mapa (o mesmo mapa do canteiro e dos materiais asfálticos). */
  onMapPoint(point: SitePoint): void {
    this.setCalculationPoint(point.latitude, point.longitude);
    this.invalidateCalculation();
  }

  /*
   * DEFINIÇÃO DO PONTO
   */

  private setCalculationPoint(latitude: number, longitude: number): void {
    this.latitude = Number(latitude.toFixed(6));

    this.longitude = Number(longitude.toFixed(6));
  }

  /*
   * VALIDAÇÃO
   */

  private isValidCoordinates(): boolean {
    if (
      this.latitude === null ||
      this.longitude === null ||
      !Number.isFinite(this.latitude) ||
      !Number.isFinite(this.longitude)
    ) {
      return false;
    }

    return (
      this.latitude >= -90 &&
      this.latitude <= 90 &&
      this.longitude >= -180 &&
      this.longitude <= 180
    );
  }

  private isValidParameters(): boolean {
    return (
      Number.isInteger(this.stationCount) &&
      this.stationCount >= 2 &&
      this.stationCount <= 5 &&
      Number.isInteger(this.adjustment) &&
      this.adjustment >= -1 &&
      this.adjustment <= 1
    );
  }

  /*
   * INVALIDAÇÃO DO RESULTADO
   *
   * Qualquer alteração nos parâmetros
   * invalida o resultado anteriormente exibido.
   */

  private invalidateCalculation(): void {
    this.calculationSubscription?.unsubscribe();

    this.calculationSubscription = undefined;

    this.calculationResult = null;

    this.stations = [];

    this.calculationError = null;
  }

  /*
   * ALTERAÇÕES DOS PARÂMETROS
   */

  onStationCountChange(): void {
    this.invalidateCalculation();
  }

  onAdjustmentChange(): void {
    this.invalidateCalculation();
  }

  onCoordinatesChange(): void {
    if (!this.isValidCoordinates()) {
      this.invalidateCalculation();

      return;
    }

    this.setCalculationPoint(this.latitude!, this.longitude!);

    this.invalidateCalculation();
  }


  /**
   * Restaura a resposta persistida ou aplica a resposta de um cálculo
   * recém-executado. Os parâmetros e as estações vêm do snapshot oficial.
   */
  private applyCalculationResponse(response: NerCalculationResponse): void {

    this.calculationResult = response;

    this.latitude = Number(response.location.latitude);
    this.longitude = Number(response.location.longitude);
    this.stationCount = response.station_count;
    this.adjustment = response.adjustment;

    this.stations = response.stations.map(station => ({
      code: station.station_code,
      name: station.station_name,
      latitude: Number(station.latitude),
      longitude: Number(station.longitude),
      nere: Number(station.nere),
      nd: station.nd === null ? null : Number(station.nd),
      sequence: station.sequence,
      distanceKm: Number(station.distance_km),
      weight: Number(station.weight),
      weightedNere: Number(station.weighted_nere)
    }));

  }


  /*
   * CÁLCULO OFICIAL
   *
   * Toda a lógica normativa é executada
   * exclusivamente pelo Budget Engine.
   */
  calculate(): void {
    if (this.isCalculating) {
      return;
    }

    this.invalidateCalculation();

    if (!this.isValidCoordinates()) {
      this.calculationError = 'Informe coordenadas geográficas válidas.';

      return;
    }

    if (!this.isValidParameters()) {
      this.calculationError = 'Verifique os parâmetros do cálculo.';

      return;
    }

    const payload: NerCalculationRequest = {
      latitude: this.latitude!,

      longitude: this.longitude!,

      station_count: this.stationCount,

      adjustment: this.adjustment,

      location_name: `Cálculo NER - ${this.latitude}, ${this.longitude}`,

      location_description:
        'Cálculo de Nível de Esforço de Roçada realizado pelo Eng-app através do Manifold API e Budget Engine.',
    };

    this.isCalculating = true;

    this.calculationSubscription = this.nerStationService
      .createCalculation(payload)
      .pipe(
        finalize(() => {
          this.isCalculating = false;
        }),
      )
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (response) => {
          this.applyCalculationResponse(response);
        },

        error: (error) => {
          console.error('Erro ao realizar cálculo NER:', error);

          this.calculationResult = null;
          this.stations = [];

          this.calculationError =
            'Não foi possível realizar o cálculo NER. Verifique a comunicação com o Manifold API e o Budget Engine.';
        },
      });
  }

  /** Vincula o cálculo atual ao orçamento de origem (substitui o anterior). */
  useInBudget(): void {
    const budgetId = this.returnBudgetId;

    const calculationId = this.calculationResult?.id;

    if (!budgetId || !calculationId || this.isLinking) {
      return;
    }

    this.isLinking = true;

    this.linkError = null;

    this.projectService.linkNerToBudget(budgetId, calculationId).pipe(refreshView(this.cdr)).subscribe({
      next: (ner) => {
        this.isLinking = false;
        this.linkedNer = ner;
        this.linkNotice = 'NER vinculado ao orçamento.';
      },
      error: (error: unknown) => {
        this.isLinking = false;
        this.linkError = apiErrorMessage(error);
      },
    });
  }

  /** Desvincula o NER do orçamento (o cálculo continua salvo no budget-engine). */
  unlinkFromBudget(): void {
    const budgetId = this.returnBudgetId;

    if (
      !budgetId ||
      !this.linkedNer ||
      this.isUnlinking
    ) {
      return;
    }

    this.dialog.confirmThen(
      'Desvincular o NER deste orçamento?',
      () => {
        this.isUnlinking = true;

        this.linkError = null;

        this.linkNotice = null;

        this.projectService.unlinkNerFromBudget(budgetId).pipe(refreshView(this.cdr)).subscribe({
          next: () => {
            this.isUnlinking = false;
            this.linkedNer = null;
            this.linkNotice = 'NER desvinculado do orçamento.';
          },
          error: (error: unknown) => {
            this.isUnlinking = false;
            this.linkError = apiErrorMessage(error);
          },
        });
      }, { confirmLabel: 'Desvincular', danger: true, view: this.cdr },
    );
  }

  /*
   * PROPRIEDADES DE APRESENTAÇÃO
   *
   * Os valores abaixo são obtidos diretamente
   * da resposta do Budget Engine.
   */

  get calculated(): boolean {
    return this.calculationResult !== null;
  }

  get nerp(): number | null {
    return this.calculationResult?.nerp ?? null;
  }

  get ner(): number | null {
    return this.calculationResult?.ner ?? null;
  }

  get sumWeightedNere(): number {
    return Number(this.calculationResult?.sum_weighted_nere ?? 0);
  }

  get sumWeights(): number {
    return Number(this.calculationResult?.sum_weights ?? 0);
  }

  get consideredStations(): NerCalculationStation[] {
    return this.stations;
  }

  /*
   * FORMATAÇÃO
   */

  formatNumber(value: number | null, digits = 2): string {
    return formatNumber(value, digits);
  }
}
