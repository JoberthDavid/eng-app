import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { formatMonthYear, formatNumber, formatPercent, normalizeDecimal } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';
import {
  AdministrationSaveBody,
  ApiAdministrationFamily,
  ApiAdministrationLine,
  ApiAdministrationService,
  ApiLocalAdministration,
  LocalAdministrationService,
} from '../../services/local-administration.service';

/** Linha do dimensionamento com o que está digitado. */
export interface LineRow {
  line: ApiAdministrationLine;
  /** Vazio = a quantidade de referência. */
  quantityText: string;
  substitute: string;
  justification: string;
  /** Função ou veículo incluído, fora da referência de conservação. */
  extra: boolean;
}

export interface ControlRow {
  serviceId: number | null;
  family: string;
  factorText: string;
  productionText: string;
  teams: string | number | null;
}

/** Decimal digitado (vírgula ou ponto): '' → null; inválido → undefined. */
export function decimalValue(text: string, digits: number, positive = false): string | null | undefined {
  const value = normalizeDecimal(text);
  if (!value) {
    return null;
  }
  if (!new RegExp(`^\\d{1,8}(\\.\\d{1,${digits}})?$`).test(value) || (positive && Number(value) <= 0)) {
    return undefined;
  }
  return value;
}

/**
 * Administração local de conservação rodoviária (Manual de Custos, Vol. 07,
 * Tabela A2). O budget-engine faz as contas; a tela grava o que o usuário
 * informa e mostra as quantidades de referência ao lado das adotadas.
 */
@Component({
  selector: 'app-budget-local-administration-page',
  imports: [IconComponent, RouterLink],
  templateUrl: './budget-local-administration-page.component.html',
  styleUrl: './budget-local-administration-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetLocalAdministrationPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly service = inject(LocalAdministrationService);

  readonly budgetId = Number(this.route.snapshot.paramMap.get('budgetId'));

  isLoading = true;
  /** Texto da ação em andamento; vazio = nenhuma. */
  busy = '';
  editing = false;
  dirty = false;
  loadError = '';
  error = '';
  message = '';
  compositionMessages: string[] = [];
  data: ApiLocalAdministration | null = null;

  dualText = '';
  thirdText = '';
  manualLaneText = '';
  workersSource: 'ESTIMATE' | 'MANUAL' = 'ESTIMATE';
  workersBasis: 'MEAN' | 'PEAK' = 'MEAN';
  workersText = '';
  rows: LineRow[] = [];
  controls: ControlRow[] = [];
  familyGroups: { name: string; families: ApiAdministrationFamily[] }[] = [];

  constructor() {
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.loadError = '';
    this.service.get(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.apply(data);
        this.isLoading = false;
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error);
        this.isLoading = false;
      },
    });
  }

  private apply(data: ApiLocalAdministration): void {
    const text = (value: string | number | null, digits: number) =>
      value === null ? '' : formatNumber(value, 0, digits, { grouping: false });
    this.data = data;
    this.dualText = text(data.dual_carriageway_km, 3);
    this.thirdText = text(data.third_lane_km, 3);
    this.manualLaneText = text(data.manual_lane_km, 3);
    this.workersSource = data.workers_source;
    this.workersBasis = data.workers_basis;
    this.workersText = text(data.manual_workers, 2);
    this.rows = data.lines.map((line) => ({
      line,
      quantityText: line.adjusted ? text(line.quantity, 6) : '',
      substitute: line.code === line.reference_code ? '' : line.code,
      justification: line.justification,
      extra: line.key.startsWith('extra.'),
    }));
    this.controls = data.controls.map((row) => ({
      serviceId: row.service_id,
      family: row.family,
      factorText: text(row.conversion_factor, 6),
      productionText: text(row.hourly_production, 6),
      teams: row.teams ?? null,
    }));
    const groups = new Map<string, ApiAdministrationFamily[]>();
    for (const family of data.families) {
      groups.set(family.group, [...(groups.get(family.group) ?? []), family]);
    }
    this.familyGroups = [...groups].map(([name, families]) => ({ name, families }));
    this.dirty = false;
  }

  // ==========================================================
  // ESTADO
  // ==========================================================

  get isFinalized(): boolean {
    return this.data?.budget_status === 'FINALIZED';
  }

  get readOnly(): boolean {
    return this.isFinalized || !this.auth.allows('budget-engine/atualizar-administracao-local');
  }

  /** Caixas liberadas: depois do lápis e sem gravação em andamento. */
  get canEdit(): boolean {
    return this.editing && !this.readOnly && !this.busy;
  }

  get base(): string {
    return `${this.data?.source_file_uf ?? ''} ${formatMonthYear(this.data?.monetary_base_date)}`.trim();
  }

  get scheduleLink(): unknown[] {
    return ['/orcamentos', this.budgetId, this.data?.quantity_source === 'WORK_PLANS' ? 'planos-trabalho' : 'cronograma'];
  }

  /** Códigos adotados sem preço no SICRO do orçamento. */
  get unpriced(): LineRow[] {
    return this.rows.filter((row) =>
      row.line.priced === false && Number(row.line.quantity ?? 0) > 0 && !row.line.driver_included);
  }

  family(key: string): ApiAdministrationFamily | undefined {
    return this.data?.families.find((family) => family.key === key);
  }

  budgetService(id: number | null): ApiAdministrationService | undefined {
    return this.data?.services.find((service) => service.id === id);
  }

  /** Unidades diferentes com conversão 1: provável esquecimento. */
  unitMismatch(row: ControlRow): boolean {
    const unit = (value: string | undefined) =>
      (value ?? '').trim().toLowerCase().replace('m2', 'm²').replace('m3', 'm³');
    const expected = unit(this.family(row.family)?.unit);
    const actual = unit(this.budgetService(row.serviceId)?.unit);
    return !!expected && !!actual && expected !== actual && Number(normalizeDecimal(row.factorText) || 1) === 1;
  }

  get availableExtras() {
    const used = new Set(this.rows.filter((row) => row.extra).map((row) => row.line.code));
    return (this.data?.extra_options ?? []).filter((option) => !used.has(option.code));
  }

  quantityInvalid(row: LineRow): boolean {
    const value = decimalValue(row.quantityText, 6);
    return value === undefined || (row.extra && value === null);
  }

  justificationMissing(row: LineRow): boolean {
    return (row.extra || !!row.quantityText.trim()) && !row.justification.trim();
  }

  /** O que impede gravar, ou ''. */
  get invalid(): string {
    if ([this.dualText, this.thirdText].some((text) => decimalValue(text, 3) === undefined)
      || decimalValue(this.manualLaneText, 3, true) === undefined) {
      return 'km de faixa: números positivos, com até 3 casas decimais.';
    }
    if (this.workersSource === 'MANUAL' && !decimalValue(this.workersText, 2)) {
      return 'Mão de obra ordinária: digite a quantidade, com até 2 casas decimais.';
    }
    const wrong = this.rows.find((row) => this.quantityInvalid(row));
    if (wrong) {
      return `Quantidade de ${wrong.line.description}: número com até 6 casas decimais.`;
    }
    const unjustified = this.rows.find((row) => this.justificationMissing(row));
    if (unjustified) {
      return `Justifique a quantidade de ${unjustified.line.description}.`;
    }
    const pairs = new Set<string>();
    for (const row of this.controls) {
      if (row.serviceId === null || !row.family) {
        return 'Controle tecnológico: escolha o serviço e a família em cada linha.';
      }
      if (decimalValue(row.factorText, 6, true) === undefined) {
        return 'Controle tecnológico: a conversão precisa ser maior que zero.';
      }
      if (this.family(row.family)?.needs_production && !decimalValue(row.productionText, 6, true)) {
        return 'Manejo florestal: informe a produção horária do serviço.';
      }
      const pair = `${row.serviceId}|${row.family}`;
      if (pairs.has(pair)) {
        return 'Controle tecnológico: o mesmo serviço está duas vezes na mesma família.';
      }
      pairs.add(pair);
    }
    return '';
  }

  format(value: string | number | null | undefined, min = 2, max = min): string {
    return value === null || value === undefined ? '—' : formatNumber(value, min, max);
  }

  percent(value: string | number | null | undefined): string {
    return formatPercent(Number(value ?? 0) * 100, 0);
  }

  when(value: string | null): string {
    return value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '';
  }

  // ==========================================================
  // EDIÇÃO
  // ==========================================================

  edit(): void {
    if (!this.readOnly) {
      this.editing = true;
    }
  }

  /** Sai da edição sem gravar. */
  cancel(): void {
    if (this.data) {
      this.apply(this.data);
    }
    this.editing = false;
    this.error = '';
  }

  text(event: Event): string {
    this.touch();
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  setSource(event: Event): void {
    this.workersSource = this.text(event) as 'ESTIMATE' | 'MANUAL';
  }

  setBasis(event: Event): void {
    this.workersBasis = this.text(event) as 'MEAN' | 'PEAK';
  }

  addExtra(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const option = this.data?.extra_options.find((item) => item.code === select.value);
    select.value = '';
    if (!option) {
      return;
    }
    this.touch();
    this.rows = [...this.rows, {
      line: {
        key: `extra.${option.code}`, parcel: 'FIXED', parcel_label: 'Fixa',
        kind: option.kind as ApiAdministrationLine['kind'],
        reference_code: option.code, code: option.code, description: option.description, source: 'Incluído',
        reference_quantity: 0, quantity: null, adjusted: true, justification: '', driver_included: false,
        unit: option.kind === 'LABOR' ? 'mês' : 'h', total: null, priced: option.priced,
        reference_priced: option.priced, equivalents: [],
      },
      quantityText: '1', substitute: '', justification: '', extra: true,
    }];
  }

  removeExtra(row: LineRow): void {
    this.touch();
    this.rows = this.rows.filter((item) => item !== row);
  }

  addControl(): void {
    this.touch();
    this.controls = [...this.controls, { serviceId: null, family: '', factorText: '1', productionText: '', teams: null }];
  }

  removeControl(row: ControlRow): void {
    this.touch();
    this.controls = this.controls.filter((item) => item !== row);
  }

  setService(row: ControlRow, event: Event): void {
    row.serviceId = Number(this.text(event)) || null;
    row.teams = null;
  }

  setFamily(row: ControlRow, event: Event): void {
    row.family = this.text(event);
    row.teams = null;
  }

  private touch(): void {
    this.dirty = true;
    this.message = '';
    this.compositionMessages = [];
  }

  // ==========================================================
  // AÇÕES
  // ==========================================================

  get saveLabel(): string {
    return this.busy || (this.data?.composition.code
      ? 'Gravar e atualizar composição' : 'Gravar e criar composição');
  }

  get canSave(): boolean {
    return !this.readOnly && !this.busy && !this.invalid && (this.dirty || !!this.data?.composition.can_create);
  }

  private body(): AdministrationSaveBody {
    return {
      dual_carriageway_km: decimalValue(this.dualText, 3) ?? '0',
      third_lane_km: decimalValue(this.thirdText, 3) ?? '0',
      manual_lane_km: decimalValue(this.manualLaneText, 3) ?? null,
      workers_source: this.workersSource,
      manual_workers: decimalValue(this.workersText, 2) ?? null,
      workers_basis: this.workersBasis,
      adjustments: this.rows
        .filter((row) => !row.extra && (row.quantityText.trim() || row.substitute))
        .map((row) => ({
          key: row.line.key,
          quantity: decimalValue(row.quantityText, 6) ?? null,
          substitute_code: row.substitute,
          justification: row.justification.trim(),
        })),
      extras: this.rows.filter((row) => row.extra).map((row) => ({
        code: row.line.code,
        quantity: decimalValue(row.quantityText, 6) ?? '0',
        justification: row.justification.trim(),
      })),
      controls: this.controls.map((row) => ({
        service_id: row.serviceId ?? 0,
        family: row.family,
        conversion_factor: decimalValue(row.factorText, 6) ?? '1',
        hourly_production: this.family(row.family)?.needs_production
          ? (decimalValue(row.productionText, 6) ?? null) : null,
      })),
    };
  }

  private run(label: string, request: Observable<ApiLocalAdministration>, done: (data: ApiLocalAdministration) => void): void {
    this.busy = label;
    this.error = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.busy = '';
        this.apply(data);
        done(data);
      },
      error: (error: unknown) => {
        this.busy = '';
        this.error = apiErrorMessage(error);
      },
    });
  }

  private store(then: (data: ApiLocalAdministration) => void): void {
    this.run('Gravando…', this.service.save(this.budgetId, this.body()), (data) => {
      this.editing = false;
      this.message = 'Administração local gravada.';
      then(data);
    });
  }

  /** Grava o que mudou e, com tudo o que o cálculo pede, cria ou atualiza a composição. */
  saveAndCompose(): void {
    if (!this.data || !this.canSave) {
      return;
    }
    if (this.dirty) {
      this.store((data) => this.compose(data));
    } else {
      this.editing = false;
      this.compose(this.data);
    }
  }

  private compose(data: ApiLocalAdministration): void {
    if (!data.composition.can_create) {
      return;
    }
    this.run('Criando a composição…', this.service.createComposition(this.budgetId), (created) => {
      this.compositionMessages = created.composition.messages ?? [];
    });
  }

  estimate(): void {
    if (this.readOnly || this.busy || this.dirty) {
      return;
    }
    this.run('Estimando a mão de obra…', this.service.estimate(this.budgetId), () => {
      this.message = 'Mão de obra estimada pelas horas do orçamento.';
    });
  }
}
