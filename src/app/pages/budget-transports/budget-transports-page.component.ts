import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute } from '@angular/router';

import { FormsModule } from '@angular/forms';

import { Observable, of, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';

import {
  ApiBudgetTransports,
  ApiTransportItem,
  ApiTransportMode,
  ApiTransportRouteInput,
  ApiTransportService,
  ApiTransportVia,
} from '../../core/integrations/budget/budget-api.models';

import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';

import { formatNumber as formatDecimal } from '../../core/format/format';
import { SupplierLocation } from '../../models/occurrence.models';
import { OccurrenceService } from '../../services/occurrence.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

export const VIAS: { via: ApiTransportVia; label: string; short: string }[] = [
  { via: 'LN', label: 'Leito natural', short: 'LN' },
  { via: 'RP', label: 'Revestimento primário', short: 'RP' },
  { via: 'PV', label: 'Pavimentada', short: 'PV' },
  { via: 'FO', label: 'Ferrovia', short: 'FO' },
];

type KmField = 'km_ln' | 'km_rp' | 'km_pv' | 'km_fo';

export interface RouteDraft {
  origin: string;
  /** Local de fornecimento escolhido como origem; null = origem digitada. */
  supplier_location_id: number | null;
  destination: string;
  km_ln: string;
  km_rp: string;
  km_pv: string;
  km_fo: string;
}

/**
 * "12,5" ou "12.5" → "12.5"; "1.234,5" → "1234.5"; vazio → "0";
 * inválido → null. Com vírgula, os pontos separam milhares.
 */
export function kmValue(text: string): string | null {
  const trimmed = text.trim();
  const value = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  if (!value) {
    return '0';
  }
  if (!/^\d+(\.\d{1,3})?$/.test(value)) {
    return null;
  }
  return value;
}

export function formatNumber(
  value: string | null | undefined,
  digits = 2,
): string {
  return formatDecimal(value, digits);
}

/** Rótulo da origem: "Pedreira Norte — Sobradinho/DF". */
export function locationLabel(location: SupplierLocation): string {
  return `${location.name} — ${location.municipality}/${location.state}`;
}

/** Distância gravada para o campo: "35.500" → "35,5"; zero → "". */
function kmText(value: string | undefined): string {
  const number = Number(value ?? 0);
  return number ? formatDecimal(number, 0, 3, { grouping: false }) : '';
}

@Component({
  selector: 'app-budget-transports-page',
  imports: [IconComponent, FormsModule],
  templateUrl: './budget-transports-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './budget-transports-page.component.scss',
})
export class BudgetTransportsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  private readonly api = inject(BudgetApiService);

  private readonly dialog = inject(ConfirmDialogService);

  private readonly occurrences = inject(OccurrenceService);

  readonly budgetId: string | null =
    this.route.snapshot.paramMap.get('budgetId');

  readonly vias = VIAS;

  readonly format = formatNumber;

  data: ApiBudgetTransports | null = null;

  loading = true;

  loadError = '';

  saving = false;

  actionError = '';

  message = '';

  /** Rotas em edição, por serviço e item; só as alteradas vão ao backend. */
  drafts = new Map<string, RouteDraft>();

  dirty = new Set<string>();

  /** Locais de fornecimento ativos (UC15), para escolher a origem. */
  locations: SupplierLocation[] = [];

  readonly locationLabel = locationLabel;

  ngOnInit(): void {
    this.load();
    this.loadLocations();
  }

  /** Sem permissão de listar locais, a origem continua só digitada. */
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

  /** Locais que vendem o material do item primeiro, depois os demais. */
  locationOptions(item: ApiTransportItem): {
    offering: SupplierLocation[];
    others: SupplierLocation[];
  } {
    const offers = (location: SupplierLocation) =>
      location.materials.some(
        (material) => material.active && material.code === item.item_code,
      );
    return {
      offering: this.locations.filter(offers),
      others: this.locations.filter((location) => !offers(location)),
    };
  }

  /** Escolha de um local: a origem passa a ser o nome dele. */
  chooseLocation(
    service: ApiTransportService,
    item: ApiTransportItem,
    locationId: number | null,
  ): void {
    const draft = this.draft(service, item);
    const previous = this.locations.find(
      (location) => location.id === draft.supplier_location_id,
    );
    draft.supplier_location_id = locationId;
    const location = this.locations.find((option) => option.id === locationId);
    if (location) {
      draft.origin = locationLabel(location);
    } else if (previous && draft.origin === locationLabel(previous)) {
      draft.origin = '';
    }
    this.touch(service, item);
  }

  load(refresh = false): void {
    if (!this.budgetId) {
      this.loading = false;
      this.loadError = 'Orçamento não informado.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.api.getTransports(Number(this.budgetId), refresh).pipe(refreshView(this.cdr)).subscribe({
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

  /** Só consulta: orçamento finalizado ou grupo sem permissão de gravar (Revisor). */
  get readOnly(): boolean {
    return (
      this.isFinalized ||
      !this.auth.allows('budget-engine/gravar-rotas-transporte')
    );
  }

  get mode(): ApiTransportMode {
    return this.data?.mode ?? 'EMBEDDED';
  }

  get criticalIssues() {
    return (this.data?.issues ?? []).filter(
      (issue) => issue.severity === 'CRITICAL',
    );
  }

  get warnings() {
    return (this.data?.issues ?? []).filter(
      (issue) => issue.severity !== 'CRITICAL',
    );
  }

  get totalMomentum(): string {
    const total = (this.data?.transports ?? []).reduce(
      (sum, item) => sum + Number(item.momentum),
      0,
    );
    return total.toString();
  }

  get hasItems(): boolean {
    return (this.data?.services ?? []).some(
      (service) => service.items.length > 0,
    );
  }

  key(service: ApiTransportService, item: ApiTransportItem): string {
    return `${service.service_id}|${item.item_code}`;
  }

  draft(service: ApiTransportService, item: ApiTransportItem): RouteDraft {
    const key = this.key(service, item);
    let draft = this.drafts.get(key);
    if (!draft) {
      const route = item.route;
      draft = {
        origin: route?.origin ?? '',
        supplier_location_id: route?.supplier_location_id ?? null,
        destination: route?.destination ?? '',
        km_ln: kmText(route?.km_ln),
        km_rp: kmText(route?.km_rp),
        km_pv: kmText(route?.km_pv),
        km_fo: kmText(route?.km_fo),
      };
      this.drafts.set(key, draft);
    }
    return draft;
  }

  hasVia(item: ApiTransportItem, via: ApiTransportVia): boolean {
    return item.transports.some((line) => line.via === via);
  }

  kmField(via: ApiTransportVia): KmField {
    return `km_${via.toLowerCase()}` as KmField;
  }

  kmInvalid(
    service: ApiTransportService,
    item: ApiTransportItem,
    via: ApiTransportVia,
  ): boolean {
    return kmValue(this.draft(service, item)[this.kmField(via)]) === null;
  }

  touch(service: ApiTransportService, item: ApiTransportItem): void {
    this.dirty.add(this.key(service, item));
    this.message = '';
  }

  /** Copia a rota do item para o mesmo item nos outros serviços. */
  copyToAll(source: ApiTransportService, item: ApiTransportItem): void {
    const route = { ...this.draft(source, item) };
    for (const service of this.data?.services ?? []) {
      const target = service.items.find(
        (other) => other.item_code === item.item_code,
      );
      if (!target || service === source) {
        continue;
      }
      Object.assign(this.draft(service, target), route);
      this.touch(service, target);
    }
  }

  servicesWith(item: ApiTransportItem): number {
    return (this.data?.services ?? []).filter((service) =>
      service.items.some((other) => other.item_code === item.item_code),
    ).length;
  }

  get invalidDrafts(): boolean {
    for (const key of this.dirty) {
      const draft = this.drafts.get(key);
      if (
        draft &&
        VIAS.some(({ via }) => kmValue(draft[this.kmField(via)]) === null)
      ) {
        return true;
      }
    }
    return false;
  }

  // ==========================================================
  // AÇÕES
  // ==========================================================

  saveRoutes(): void {
    if (!this.budgetId || this.dirty.size === 0 || this.invalidDrafts) {
      return;
    }
    const routes: ApiTransportRouteInput[] = [...this.dirty].map((key) => {
      const [serviceId, itemCode] = key.split('|');
      const draft = this.drafts.get(key) as RouteDraft;
      return {
        service_id: Number(serviceId),
        item_code: itemCode,
        origin: draft.origin.trim(),
        supplier_location_id: draft.supplier_location_id,
        destination: draft.destination.trim(),
        km_ln: kmValue(draft.km_ln) as string,
        km_rp: kmValue(draft.km_rp) as string,
        km_pv: kmValue(draft.km_pv) as string,
        km_fo: kmValue(draft.km_fo) as string,
      };
    });
    this.run(
      this.api.saveTransportRoutes(Number(this.budgetId), routes),
      `${routes.length} rota(s) gravada(s).`,
    );
  }

  setMode(mode: ApiTransportMode): void {
    if (!this.budgetId || mode === this.mode) {
      return;
    }
    const budgetId = Number(this.budgetId);
    const change = () =>
      this.run(
        this.api.updateTransportMode(budgetId, mode),
        mode === 'EMBEDDED'
          ? 'O transporte entra no custo unitário das composições.'
          : 'Importe os transportes para incluí-los nos serviços do orçamento.',
      );

    if (
      mode !== 'EMBEDDED' ||
      (this.data?.transport_compositions.length ?? 0) === 0
    ) {
      change();
      return;
    }

    this.dialog.confirmThen(
      'As composições de transporte importadas serão excluídas dos serviços. Continuar?',
      change,
      { view: this.cdr },
    );
  }

  /** Com o transporte nos serviços (e quem pode gravar), recalcular também atualiza os serviços. */
  get recalculateUpdatesServices(): boolean {
    return this.mode === 'SERVICES' && !this.readOnly;
  }

  get recalculateLabel(): string {
    if (!this.recalculateUpdatesServices) {
      return 'Recalcular fatores';
    }
    return (this.data?.transport_compositions.length ?? 0) > 0
      ? 'Recalcular fatores e atualizar transportes nos serviços'
      : 'Recalcular fatores e importar transportes nos serviços';
  }

  /**
   * Recalcular fatores e, no modo de transporte nos serviços, atualizar as
   * composições de transporte nos serviços (os dois botões de antes, numa ação).
   * Os serviços só são atualizados quando o recálculo fecha todos os fatores.
   */
  recalculate(): void {
    if (!this.budgetId) {
      return;
    }
    const budgetId = Number(this.budgetId);
    const updatesServices = this.recalculateUpdatesServices;
    let updated = false;
    this.saving = true;
    this.actionError = '';
    this.message = '';
    this.api
      .getTransports(budgetId, true)
      .pipe(
        switchMap((data) => {
          if (updatesServices && data.complete) {
            updated = true;
            return this.api.generateTransportServices(budgetId);
          }
          return of(data);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: (data) => {
          this.saving = false;
          this.apply(data);
          this.message = updated
            ? 'Fatores recalculados e composições de transporte atualizadas nos serviços.'
            : updatesServices
              ? 'Fatores recalculados. Os serviços não foram atualizados: há fatores incompletos.'
              : 'Fatores recalculados.';
        },
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  private run(request: Observable<ApiBudgetTransports>, message: string): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.saving = false;
        this.apply(data);
        this.message = message;
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  private apply(data: ApiBudgetTransports): void {
    this.data = data;
    this.drafts.clear();
    this.dirty.clear();
  }
}
