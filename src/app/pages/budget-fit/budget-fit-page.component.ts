import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import {
  ApiBudgetFit,
  ApiFitInput,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { formatNumber, formatPercent } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import { decimalValue } from '../budget-mobilization/budget-mobilization-page.component';

export interface StretchDraft {
  snv: string;
  start: string;
  end: string;
  length_km: string;
  base_vmd: string;
}

export interface UrbanCenterDraft {
  city: string;
  perimeter_km: string;
  /** Em %, de 0 a 5. */
  factor: string;
}

export interface FitDraft {
  method: string;
  base_year: string;
  target_year: string;
  /** Em %. */
  growth_rate: string;
  all_services: boolean;
  service_ids: Set<number>;
  stretches: StretchDraft[];
  urban_centers: UrbanCenterDraft[];
}

/** Fração do backend ("0.0193") → % (1,93%). */
export function fractionPercent(value: string | number | null | undefined, digits = 2): string {
  return value === null || value === undefined || value === '' ? '—' : formatPercent(Number(value) * 100, digits);
}

/** Fração ("0.0300") → texto do campo em % ("3"). */
function percentField(fraction: string): string {
  return formatNumber(Number(fraction) * 100, 0, 2, { grouping: false });
}

/** % digitado ("1,5") → fração com 4 casas ("0.0150"); inválido → null. */
export function percentToFraction(text: string): string | null {
  const value = decimalValue(text, 2);
  return value === null ? null : (Number(value) / 100).toFixed(4);
}

function kmField(value: string): string {
  return formatNumber(Number(value), 0, 3, { grouping: false });
}

const URBAN_FACTOR_MAX_PERCENT = 5;

/**
 * FIT — fator de interferência do tráfego do orçamento (UC9): trechos da
 * rodovia com o VMD contado, centros urbanos e os serviços em que o FIT
 * entra. O cálculo é do budget-engine (fit/domain/calculation.py); o método
 * vem da lista `methods` da API, que vai ganhar o segundo método (mais atual)
 * quando ele for definido.
 */
@Component({
  selector: 'app-budget-fit-page',
  imports: [RouterLink, FormsModule],
  templateUrl: './budget-fit-page.component.html',
  styleUrl: './budget-fit-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetFitPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);

  readonly budgetId: string | null = this.route.snapshot.paramMap.get('budgetId');

  readonly percent = fractionPercent;
  readonly number = formatNumber;
  readonly urbanFactorMax = URBAN_FACTOR_MAX_PERCENT;

  data: ApiBudgetFit | null = null;
  draft: FitDraft | null = null;
  dirty = false;

  loading = true;
  loadError = '';
  saving = false;
  actionError = '';
  message = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.budgetId) {
      this.loading = false;
      this.loadError = 'Orçamento não informado.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.api
      .getFit(Number(this.budgetId))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (data) => {
          this.loading = false;
          this.apply(data);
        },
        error: (error) => {
          this.loading = false;
          this.loadError = apiErrorMessage(error);
        },
      });
  }

  // ==========================================================
  // ESTADO
  // ==========================================================

  get isFinalized(): boolean {
    return this.data?.budget_status === 'FINALIZED';
  }

  /** Orçamento finalizado ou perfil sem gravação (Revisor). */
  get readOnly(): boolean {
    return this.isFinalized || !this.auth.allows('budget-engine/gravar-fit-orcamento');
  }

  get criticalIssues() {
    return (this.data?.issues ?? []).filter((issue) => issue.severity === 'CRITICAL');
  }

  get warnings() {
    return (this.data?.issues ?? []).filter((issue) => issue.severity !== 'CRITICAL');
  }

  get methodLabel(): string {
    return this.data?.methods.find((item) => item.code === this.data?.method)?.label ?? this.data?.method ?? '';
  }

  /** Serviços em que o FIT entra hoje (o que está gravado). */
  get appliedServices(): number {
    return (this.data?.services ?? []).filter((service) => service.applies).length;
  }

  // ==========================================================
  // VALIDAÇÃO
  // ==========================================================

  private yearInvalid(text: string): boolean {
    const year = Number(text.trim());
    return !/^\d{4}$/.test(text.trim()) || year < 1950 || year > 2100;
  }

  get baseYearInvalid(): boolean {
    return !!this.draft && this.yearInvalid(this.draft.base_year);
  }

  get targetYearInvalid(): boolean {
    return (
      !!this.draft &&
      (this.yearInvalid(this.draft.target_year) ||
        (!this.baseYearInvalid && Number(this.draft.target_year) < Number(this.draft.base_year)))
    );
  }

  get growthInvalid(): boolean {
    const value = this.draft ? percentToFraction(this.draft.growth_rate) : '0';
    return value === null || Number(value) > 1;
  }

  snvInvalid(row: StretchDraft): boolean {
    return !row.snv.trim() || row.snv.trim().length > 20;
  }

  lengthInvalid(text: string): boolean {
    return decimalValue(text, 3) === null;
  }

  vmdInvalid(row: StretchDraft): boolean {
    return !/^\d{1,7}$/.test(row.base_vmd.trim());
  }

  cityInvalid(row: UrbanCenterDraft): boolean {
    return !row.city.trim();
  }

  factorInvalid(row: UrbanCenterDraft): boolean {
    const value = percentToFraction(row.factor);
    return value === null || Number(value) * 100 > URBAN_FACTOR_MAX_PERCENT;
  }

  get invalid(): boolean {
    const draft = this.draft;
    if (!draft) {
      return true;
    }
    return (
      this.baseYearInvalid ||
      this.targetYearInvalid ||
      this.growthInvalid ||
      draft.stretches.some(
        (row) => this.snvInvalid(row) || this.lengthInvalid(row.length_km) || this.vmdInvalid(row),
      ) ||
      draft.urban_centers.some(
        (row) => this.cityInvalid(row) || this.lengthInvalid(row.perimeter_km) || this.factorInvalid(row),
      )
    );
  }

  // ==========================================================
  // EDIÇÃO
  // ==========================================================

  touch(): void {
    this.dirty = true;
    this.message = '';
  }

  addStretch(): void {
    this.draft?.stretches.push({ snv: '', start: '', end: '', length_km: '', base_vmd: '' });
    this.touch();
  }

  removeStretch(index: number): void {
    this.draft?.stretches.splice(index, 1);
    this.touch();
  }

  addUrbanCenter(): void {
    this.draft?.urban_centers.push({ city: '', perimeter_km: '', factor: String(URBAN_FACTOR_MAX_PERCENT) });
    this.touch();
  }

  removeUrbanCenter(index: number): void {
    this.draft?.urban_centers.splice(index, 1);
    this.touch();
  }

  serviceSelected(id: number): boolean {
    return !!this.draft && (this.draft.all_services || this.draft.service_ids.has(id));
  }

  setAllServices(checked: boolean): void {
    if (this.draft) {
      this.draft.all_services = checked;
      this.touch();
    }
  }

  toggleService(id: number, checked: boolean): void {
    if (!this.draft) {
      return;
    }
    if (checked) {
      this.draft.service_ids.add(id);
    } else {
      this.draft.service_ids.delete(id);
    }
    this.touch();
  }

  /** Grava tudo de uma vez: o backend troca as listas inteiras. */
  save(): void {
    const draft = this.draft;
    if (!this.budgetId || !draft || this.invalid || (!this.dirty && this.data?.configured)) {
      return;
    }
    const input: ApiFitInput = {
      method: draft.method,
      base_year: Number(draft.base_year),
      target_year: Number(draft.target_year),
      growth_rate: percentToFraction(draft.growth_rate) as string,
      all_services: draft.all_services,
      service_ids: draft.all_services ? [] : [...draft.service_ids],
      stretches: draft.stretches.map((row) => ({
        snv: row.snv.trim(),
        start: row.start.trim(),
        end: row.end.trim(),
        length_km: decimalValue(row.length_km, 3) as string,
        base_vmd: Number(row.base_vmd.trim()),
      })),
      urban_centers: draft.urban_centers.map((row) => ({
        city: row.city.trim(),
        perimeter_km: decimalValue(row.perimeter_km, 3) as string,
        factor: percentToFraction(row.factor) as string,
      })),
    };

    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .saveFit(Number(this.budgetId), input)
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (data) => {
          this.saving = false;
          this.apply(data);
          this.message = 'FIT gravado. O cálculo do orçamento já usa o novo valor.';
        },
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  private apply(data: ApiBudgetFit): void {
    this.data = data;
    this.draft = {
      method: data.method,
      base_year: String(data.base_year),
      target_year: String(data.target_year),
      growth_rate: percentField(data.growth_rate),
      all_services: data.all_services,
      service_ids: new Set(
        data.all_services ? [] : data.services.filter((service) => service.applies).map((service) => service.id),
      ),
      stretches: data.stretches.map((row) => ({
        snv: row.snv,
        start: row.start,
        end: row.end,
        length_km: kmField(row.length_km),
        base_vmd: String(row.base_vmd),
      })),
      urban_centers: data.urban_centers.map((row) => ({
        city: row.city,
        perimeter_km: kmField(row.perimeter_km),
        factor: percentField(row.factor),
      })),
    };
    this.dirty = false;
  }
}
