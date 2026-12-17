import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';

import { FormsModule } from '@angular/forms';

import { Observable } from 'rxjs';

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
import { refreshView } from '../../core/view/refresh-view';

export const VIAS: { via: ApiTransportVia; label: string; short: string }[] = [
  { via: 'LN', label: 'Leito natural', short: 'LN' },
  { via: 'RP', label: 'Revestimento primário', short: 'RP' },
  { via: 'PV', label: 'Pavimentada', short: 'PV' },
  { via: 'FO', label: 'Ferrovia', short: 'FO' },
];

type KmField = 'km_ln' | 'km_rp' | 'km_pv' | 'km_fo';

export interface RouteDraft {
  origin: string;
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

/** Distância gravada para o campo: "35.500" → "35,5"; zero → "". */
function kmText(value: string | undefined): string {
  const number = Number(value ?? 0);
  return number ? formatDecimal(number, 0, 3, { grouping: false }) : '';
}

@Component({
  selector: 'app-budget-transports-page',
  imports: [RouterLink, FormsModule],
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

  ngOnInit(): void {
    this.load();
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

  generateServices(): void {
    if (!this.budgetId) {
      return;
    }
    this.run(
      this.api.generateTransportServices(Number(this.budgetId)),
      'Composições de transporte atualizadas nos serviços.',
    );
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
