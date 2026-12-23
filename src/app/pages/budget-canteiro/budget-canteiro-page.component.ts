import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { formatNumber, formatPercent, normalizeDecimal } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import {
  ApiCanteiro,
  ApiCanteiroInstallation,
  ApiCanteiroInstallationReference,
  CanteiroService,
} from '../../services/canteiro.service';

/** Uma instalação na tela: a referência do catálogo e a quantidade digitada. */
export interface InstallationRow {
  id: number;
  code: string;
  name: string;
  container_code: string;
  container_description: string;
  unit_area_m2: number;
  position: number;
  /** Texto digitado; vazio = 0. */
  quantityText: string;
  /** Gravada no orçamento, mas fora do catálogo ativo do pricebook. */
  outOfCatalog: boolean;
}

/** Maior quantidade aceita pelo budget-engine (smallint). */
export const MAX_QUANTITY = 32767;

/** Quantidade digitada: '' → 0; inteiro de 0 a 32767; inválida → null. */
export function quantityValue(text: string): number | null {
  const value = text.trim();
  if (!value) {
    return 0;
  }
  if (!/^\d+$/.test(value)) {
    return null;
  }
  const number = Number(value);
  return number <= MAX_QUANTITY ? number : null;
}

/** Extensão digitada (km, vírgula ou ponto): '' → null; inválida → undefined. */
export function lengthValue(text: string): string | null | undefined {
  const value = normalizeDecimal(text);
  if (!value) {
    return null;
  }
  if (!/^\d+(\.\d{1,3})?$/.test(value) || Number(value) <= 0) {
    return undefined;
  }
  return Number(value).toFixed(3);
}

/**
 * Instalação de canteiro do orçamento: quantitativos físicos (instalações,
 * área coberta e área do terreno) para a composição do canteiro. As
 * instalações e os contêineres vêm do catálogo de referência do
 * pricebook-engine; só a quantidade é editável. Sem valores monetários.
 */
@Component({
  selector: 'app-budget-canteiro-page',
  imports: [RouterLink],
  templateUrl: './budget-canteiro-page.component.html',
  styleUrl: './budget-canteiro-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetCanteiroPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly canteiroService = inject(CanteiroService);

  readonly budgetId = Number(this.route.snapshot.paramMap.get('budgetId'));
  readonly maxQuantity = MAX_QUANTITY;

  isLoading = true;
  isSaving = false;
  loadError = '';
  error = '';
  message = '';
  dirty = false;
  canteiro: ApiCanteiro | null = null;
  rows: InstallationRow[] = [];
  /** Extensão digitada quando os domínios do SNV não dão a extensão. */
  manualLengthText = '';

  constructor() {
    this.load();
  }

  load(): void {
    this.isLoading = true;
    this.loadError = '';
    forkJoin({
      canteiro: this.canteiroService.get(this.budgetId),
      references: this.canteiroService.listInstallations(),
    }).pipe(refreshView(this.cdr)).subscribe({
      next: ({ canteiro, references }) => {
        this.apply(canteiro, references);
        this.isLoading = false;
      },
      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error);
        this.isLoading = false;
      },
    });
  }

  private apply(canteiro: ApiCanteiro, references: ApiCanteiroInstallationReference[]): void {
    this.canteiro = canteiro;
    this.manualLengthText = canteiro.manual_segment_length_km === null
      ? ''
      : formatNumber(canteiro.manual_segment_length_km, 0, 3, { grouping: false });
    const saved = new Map(canteiro.installations.map((row) => [row.catalog_installation_id, row]));
    const rows: InstallationRow[] = references.map((reference) => ({
      id: reference.id,
      code: reference.code,
      name: reference.name,
      container_code: reference.container_code,
      container_description: reference.container_description,
      unit_area_m2: Number(reference.unit_area_m2),
      position: reference.position,
      quantityText: String(saved.get(reference.id)?.quantity ?? 0),
      outOfCatalog: false,
    }));
    // Instalação gravada que saiu do catálogo: fica na tela (com a área
    // gravada) para o usuário zerar ou manter, em vez de sumir ao gravar.
    const known = new Set(references.map((reference) => reference.id));
    for (const row of canteiro.installations) {
      if (!known.has(row.catalog_installation_id) && row.quantity > 0) {
        rows.push({
          id: row.catalog_installation_id,
          code: row.installation_code,
          name: row.installation_name,
          container_code: row.container_code,
          container_description: row.container_description,
          unit_area_m2: Number(row.unit_area_m2),
          position: row.position,
          quantityText: String(row.quantity),
          outOfCatalog: true,
        });
      }
    }
    this.rows = rows;
    this.dirty = false;
  }

  // ==========================================================
  // ESTADO
  // ==========================================================

  get isFinalized(): boolean {
    return this.canteiro?.budget_status === 'FINALIZED';
  }

  /** Orçamento finalizado ou perfil sem gravação (Revisor). */
  get readOnly(): boolean {
    return this.isFinalized || !this.auth.allows('budget-engine/atualizar-canteiro');
  }

  /** Extensão pelos domínios do SNV (a manual não vale quando ela existe). */
  get fromDomains(): boolean {
    return this.canteiro?.segment_length_source === 'SNV';
  }

  get manualLength(): string | null | undefined {
    return lengthValue(this.manualLengthText);
  }

  get segmentLength(): number | null {
    if (this.fromDomains) {
      return Number(this.canteiro?.segment_length_km);
    }
    const manual = this.manualLength;
    return manual ? Number(manual) : null;
  }

  get cp(): number | null {
    return this.segmentLength === null ? null : this.segmentLength / 100;
  }

  get ratio(): number {
    return Number(this.canteiro?.covered_land_ratio ?? 0.5);
  }

  quantity(row: InstallationRow): number {
    return quantityValue(row.quantityText) ?? 0;
  }

  quantityInvalid(row: InstallationRow): boolean {
    return quantityValue(row.quantityText) === null;
  }

  rowArea(row: InstallationRow): number {
    return this.quantity(row) * row.unit_area_m2;
  }

  get coveredArea(): number {
    return this.rows.reduce((sum, row) => sum + this.rowArea(row), 0);
  }

  get landArea(): number | null {
    return this.ratio ? this.coveredArea / this.ratio : null;
  }

  /** Itens da composição: instalações agrupadas por tipo de contêiner. */
  get outputRows(): { code: string; name: string; quantity: number; area: number }[] {
    const groups = new Map<string, { code: string; name: string; quantity: number; area: number }>();
    for (const row of this.rows) {
      const quantity = this.quantity(row);
      if (!quantity) {
        continue;
      }
      const current = groups.get(row.container_code) ?? {
        code: row.container_code, name: row.container_description, quantity: 0, area: 0,
      };
      current.quantity += quantity;
      current.area += quantity * row.unit_area_m2;
      groups.set(row.container_code, current);
    }
    return [...groups.values()];
  }

  /** Mensagem do que impede gravar, ou ''. */
  get invalid(): string {
    if (this.rows.some((row) => this.quantityInvalid(row))) {
      return `Quantidade: número inteiro de 0 a ${MAX_QUANTITY}.`;
    }
    if (!this.fromDomains && this.manualLength === undefined) {
      return 'Extensão do segmento: número maior que zero, com até 3 casas decimais.';
    }
    return '';
  }

  get scheduleLink(): unknown[] {
    return this.canteiro?.quantity_source === 'WORK_PLANS'
      ? ['/orcamentos', this.budgetId, 'planos-trabalho']
      : ['/orcamentos', this.budgetId, 'cronograma'];
  }

  // ==========================================================
  // EDIÇÃO
  // ==========================================================

  setQuantity(row: InstallationRow, event: Event): void {
    row.quantityText = (event.target as HTMLInputElement).value;
    this.touch();
  }

  setManualLength(event: Event): void {
    this.manualLengthText = (event.target as HTMLInputElement).value;
    this.touch();
  }

  private touch(): void {
    this.dirty = true;
    this.message = '';
  }

  format(value: number | string | null | undefined, digits = 2): string {
    return formatNumber(value, digits);
  }

  percent(value: number | string | null | undefined): string {
    return formatPercent(Number(value ?? 0) * 100, 0);
  }

  save(): void {
    if (!this.canteiro || this.isSaving || this.readOnly || !this.dirty || this.invalid) {
      return;
    }
    this.isSaving = true;
    this.error = '';
    const installations: ApiCanteiroInstallation[] = this.rows.map((row) => ({
      catalog_installation_id: row.id,
      installation_code: row.code,
      installation_name: row.name,
      container_code: row.container_code,
      container_description: row.container_description,
      unit_area_m2: row.unit_area_m2.toFixed(3),
      quantity: this.quantity(row),
      position: row.position,
    }));
    this.canteiroService.save(this.budgetId, {
      manual_segment_length_km: this.fromDomains ? null : (this.manualLength ?? null),
      installations,
    }).pipe(refreshView(this.cdr)).subscribe({
      next: (canteiro) => {
        this.canteiro = canteiro;
        this.isSaving = false;
        this.dirty = false;
        this.message = 'Quantitativos do canteiro gravados.';
      },
      error: (error: unknown) => {
        this.isSaving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}
