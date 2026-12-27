import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import { switchMap } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import {
  ApiBudgetMobilization,
  ApiMobilizationEquipment,
  ApiMobilizationEquipmentInput,
  ApiMobilizationInput,
  ApiMobilizationMode,
  ApiMobilizationTransporter,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { formatMoney, formatNumber } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import { SupplierLocation } from '../../models/occurrence.models';
import { OccurrenceService } from '../../services/occurrence.service';
import { IconComponent } from '../../components/icon/icon.component';

export const MODES: { mode: ApiMobilizationMode; label: string }[] = [
  { mode: 'TRANSPORTED', label: 'Em conjunto transportador' },
  { mode: 'SELF_PROPELLED', label: 'Por meios próprios' },
  { mode: 'EXCLUDED', label: 'Fora da mobilização' },
];

/** Vias da rota da base até a obra (sem ferrovia). */
export const ROUTE_VIAS = [
  { via: 'ln', label: 'Leito natural', km: 'km_ln', speed: 'speed_ln' },
  { via: 'rp', label: 'Revestimento primário', km: 'km_rp', speed: 'speed_rp' },
  { via: 'pv', label: 'Pavimentada', km: 'km_pv', speed: 'speed_pv' },
] as const;

type Via = (typeof ROUTE_VIAS)[number]['via'];

export interface RouteDraft {
  origin: string;
  supplier_location_id: number | null;
  destination: string;
  km_ln: string;
  km_rp: string;
  km_pv: string;
  speed_ln: string;
  speed_rp: string;
  speed_pv: string;
  loading_hours: string;
  default_transporter_code: string;
}

export interface EquipmentDraft {
  quantity: string;
  mode: ApiMobilizationMode;
  /** '' = transportador padrão do orçamento. */
  transporter_code: string;
}

/**
 * Número digitado em pt-BR → texto com ponto ("12,5" → "12.5"; com vírgula,
 * os pontos separam milhares). Vazio → "0"; inválido ou com mais casas que
 * `places` → null.
 */
export function decimalValue(text: string, places: number): string | null {
  const trimmed = text.trim();
  const value = trimmed.includes(',') ? trimmed.replace(/\./g, '').replace(',', '.') : trimmed;
  if (!value) {
    return '0';
  }
  const pattern = new RegExp(`^\\d+(\\.\\d{1,${places}})?$`);
  return pattern.test(value) ? value : null;
}

/** "40.00" → "40"; "35.500" → "35,5"; zero → "" (campo vazio). */
function fieldText(value: string, places: number, keepZero = false): string {
  const amount = Number(value);
  if (!amount && !keepZero) {
    return '';
  }
  return formatNumber(amount, 0, places, { grouping: false });
}

export function locationLabel(location: SupplierLocation): string {
  return `${location.name} — ${location.municipality}/${location.state}`;
}

/**
 * Mobilização e desmobilização de equipamentos do orçamento (UC16): a rota
 * da base até a obra e, por equipamento das composições, a quantidade, o
 * modo e o transportador. O cálculo é do budget-engine.
 */
@Component({
  selector: 'app-budget-mobilization-page',
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './budget-mobilization-page.component.html',
  styleUrl: './budget-mobilization-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetMobilizationPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly occurrences = inject(OccurrenceService);

  readonly budgetId: string | null = this.route.snapshot.paramMap.get('budgetId');

  readonly modes = MODES;
  readonly vias = ROUTE_VIAS;
  readonly money = formatMoney;
  readonly number = formatNumber;
  readonly locationLabel = locationLabel;

  data: ApiBudgetMobilization | null = null;

  loading = true;
  loadError = '';
  saving = false;
  actionError = '';
  message = '';

  routeDraft: RouteDraft | null = null;
  routeDirty = false;

  /** Equipamentos em edição; só os alterados vão ao backend. */
  drafts = new Map<string, EquipmentDraft>();
  dirty = new Set<string>();
  /** Equipamentos que voltam aos padrões ao gravar. */
  resets = new Set<string>();

  /** Locais das ocorrências (UC15), para a origem. */
  locations: SupplierLocation[] = [];

  ngOnInit(): void {
    this.load();
    this.loadLocations();
  }

  load(refresh = false): void {
    if (!this.budgetId) {
      this.loading = false;
      this.loadError = 'Orçamento não informado.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.api
      .getMobilization(Number(this.budgetId), refresh)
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

  private loadLocations(): void {
    if (!this.auth.can('budget-engine/listar-locais')) {
      return;
    }
    this.occurrences
      .getLocations()
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (locations) => {
          this.locations = locations
            .filter((location) => location.active)
            .sort((a, b) => locationLabel(a).localeCompare(locationLabel(b), 'pt-BR'));
        },
        error: () => (this.locations = []),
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
    return this.isFinalized || !this.auth.allows('budget-engine/gravar-mobilizacao-orcamento');
  }

  get criticalIssues() {
    return (this.data?.issues ?? []).filter((issue) => issue.severity === 'CRITICAL');
  }

  get warnings() {
    return (this.data?.issues ?? []).filter((issue) => issue.severity !== 'CRITICAL');
  }

  get moving(): number {
    return (this.data?.equipments ?? []).filter(
      (item) => item.mode !== 'EXCLUDED' && item.quantity > 0,
    ).length;
  }

  get hasChanges(): boolean {
    return this.routeDirty || this.dirty.size > 0 || this.resets.size > 0;
  }

  draft(item: ApiMobilizationEquipment): EquipmentDraft {
    let draft = this.drafts.get(item.code);
    if (!draft) {
      draft = {
        quantity: String(item.quantity),
        mode: item.mode,
        transporter_code:
          item.transporter && item.transporter.code !== this.data?.default_transporter_code
            ? item.transporter.code
            : '',
      };
      this.drafts.set(item.code, draft);
    }
    return draft;
  }

  transporterLabel(transporter: ApiMobilizationTransporter): string {
    const price = transporter.productive_price === null ? 'sem CHP' : `${this.money(transporter.productive_price)}/h`;
    return `${transporter.code} · ${transporter.description || 'sem descrição'} · ${price}`;
  }

  get defaultTransporter(): ApiMobilizationTransporter | undefined {
    const code = this.routeDraft?.default_transporter_code ?? this.data?.default_transporter_code;
    return this.data?.transporters.find((item) => item.code === code);
  }

  // ==========================================================
  // VALIDAÇÃO
  // ==========================================================

  kmInvalid(via: Via): boolean {
    return !!this.routeDraft && decimalValue(this.routeDraft[`km_${via}`], 3) === null;
  }

  speedInvalid(via: Via): boolean {
    if (!this.routeDraft) {
      return false;
    }
    const value = decimalValue(this.routeDraft[`speed_${via}`], 2);
    return value === null || Number(value) <= 0;
  }

  get loadingInvalid(): boolean {
    return !!this.routeDraft && decimalValue(this.routeDraft.loading_hours, 4) === null;
  }

  quantityInvalid(code: string): boolean {
    const draft = this.drafts.get(code);
    return !!draft && !/^\d{1,3}$/.test(draft.quantity.trim());
  }

  get invalid(): boolean {
    return (
      this.vias.some(({ via }) => this.kmInvalid(via) || this.speedInvalid(via)) ||
      this.loadingInvalid ||
      [...this.dirty].some((code) => this.quantityInvalid(code))
    );
  }

  // ==========================================================
  // EDIÇÃO
  // ==========================================================

  touchRoute(): void {
    this.routeDirty = true;
    this.message = '';
  }

  chooseLocation(locationId: number | null): void {
    if (!this.routeDraft) {
      return;
    }
    const previous = this.locations.find((item) => item.id === this.routeDraft?.supplier_location_id);
    this.routeDraft.supplier_location_id = locationId;
    const location = this.locations.find((item) => item.id === locationId);
    if (location) {
      this.routeDraft.origin = locationLabel(location);
    } else if (previous && this.routeDraft.origin === locationLabel(previous)) {
      this.routeDraft.origin = '';
    }
    this.touchRoute();
  }

  touch(item: ApiMobilizationEquipment): void {
    this.dirty.add(item.code);
    this.resets.delete(item.code);
    this.message = '';
  }

  /** Volta o equipamento aos padrões (quantidade 1, modo pela descrição). */
  reset(item: ApiMobilizationEquipment): void {
    this.dirty.delete(item.code);
    this.resets.add(item.code);
    this.drafts.delete(item.code);
    this.save();
  }

  save(): void {
    if (!this.budgetId || !this.hasChanges || this.invalid || !this.routeDraft) {
      return;
    }
    this.submit(this.changes(), 'Mobilização gravada.');
  }

  get recalculateLabel(): string {
    if (this.readOnly) {
      return 'Recalcular';
    }
    return this.data?.composition?.main_code ? 'Recalcular e atualizar composição' : 'Recalcular e criar composição';
  }

  /**
   * Recalcular (os equipamentos das composições podem ter mudado) e, para quem
   * grava, criar ou atualizar a composição da mobilização no orçamento com o
   * cálculo novo (os antigos "Recalcular" e "Atualizar composição" numa ação).
   * Alterações ainda não gravadas vão junto.
   */
  recalculate(): void {
    if (!this.budgetId) {
      return;
    }
    if (this.readOnly) {
      this.load(true);
      return;
    }
    if (this.invalid || !this.routeDraft) {
      return;
    }
    const budgetId = Number(this.budgetId);
    const input = this.hasChanges ? this.changes() : {};
    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .getMobilization(budgetId, true)
      .pipe(
        switchMap(() => this.api.saveMobilization(budgetId, input)),
        refreshView(this.cdr),
      )
      .subscribe({
        next: (data) => this.saved(data, 'Mobilização recalculada.'),
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  private changes(): ApiMobilizationInput {
    const input: ApiMobilizationInput = {};
    if (!this.routeDraft) {
      return input;
    }
    if (this.routeDirty) {
      const route = this.routeDraft;
      Object.assign(input, {
        origin: route.origin.trim(),
        supplier_location_id: route.supplier_location_id,
        destination: route.destination.trim(),
        km_ln: decimalValue(route.km_ln, 3),
        km_rp: decimalValue(route.km_rp, 3),
        km_pv: decimalValue(route.km_pv, 3),
        speed_ln: decimalValue(route.speed_ln, 2),
        speed_rp: decimalValue(route.speed_rp, 2),
        speed_pv: decimalValue(route.speed_pv, 2),
        loading_hours: decimalValue(route.loading_hours, 4),
        default_transporter_code: route.default_transporter_code,
      });
    }
    const equipments: ApiMobilizationEquipmentInput[] = [
      ...[...this.resets].map((code) => ({ code, default: true })),
      ...[...this.dirty].map((code) => {
        const draft = this.drafts.get(code) as EquipmentDraft;
        return {
          code,
          quantity: Number(draft.quantity.trim()),
          mode: draft.mode,
          transporter_code: draft.mode === 'TRANSPORTED' ? draft.transporter_code : '',
        };
      }),
    ];
    if (equipments.length) {
      input.equipments = equipments;
    }
    return input;
  }

  private submit(input: ApiMobilizationInput, done: string): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .saveMobilization(Number(this.budgetId), input)
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (data) => this.saved(data, done),
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  private saved(data: ApiBudgetMobilization, done: string): void {
    this.saving = false;
    this.apply(data);
    const composition = data.composition;
    const created = composition?.main_code
      ? ` Composição ${composition.main_code} ${composition.created ? 'criada' : 'atualizada'}.`
      : '';
    this.message = done + created;
  }

  private apply(data: ApiBudgetMobilization): void {
    this.data = data;
    const route = data.route;
    this.routeDraft = {
      origin: route.origin,
      supplier_location_id: route.supplier_location_id,
      destination: route.destination,
      km_ln: fieldText(route.km_ln, 3),
      km_rp: fieldText(route.km_rp, 3),
      km_pv: fieldText(route.km_pv, 3),
      speed_ln: fieldText(route.speed_ln, 2, true),
      speed_rp: fieldText(route.speed_rp, 2, true),
      speed_pv: fieldText(route.speed_pv, 2, true),
      loading_hours: fieldText(route.loading_hours, 4),
      default_transporter_code: data.default_transporter_code,
    };
    this.routeDirty = false;
    this.drafts.clear();
    this.dirty.clear();
    this.resets.clear();
  }
}
