import { ChangeDetectionStrategy, ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { refreshView } from '../../core/view/refresh-view';
import { apiErrorMessage } from '../../core/api/api-error';
import { ApiCanteiro, ApiCanteiroInstallation, ApiCanteiroInstallationReference, CanteiroService } from '../../services/canteiro.service';

interface InstallationRow extends ApiCanteiroInstallationReference {
  quantity: number;
}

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
  private readonly canteiroService = inject(CanteiroService);

  budgetId = Number(this.route.snapshot.paramMap.get('budgetId'));
  isLoading = true;
  isSaving = false;
  error: string | null = null;
  saved = false;
  canteiro: ApiCanteiro | null = null;
  rows: InstallationRow[] = [];
  manualSegmentLengthKm: number | null = null;

  constructor() {
    forkJoin({
      canteiro: this.canteiroService.get(this.budgetId),
      references: this.canteiroService.listInstallations(),
    }).pipe(refreshView(this.cdr)).subscribe({
      next: ({ canteiro, references }) => {
        this.canteiro = canteiro;
        this.manualSegmentLengthKm = canteiro.manual_segment_length_km === null ? null : Number(canteiro.manual_segment_length_km);
        const saved = new Map(canteiro.installations.map(row => [row.catalog_installation_id, row.quantity]));
        this.rows = references.map(reference => ({ ...reference, quantity: saved.get(reference.id) ?? 0 }));
        this.isLoading = false;
      },
      error: (error: unknown) => {
        this.error = apiErrorMessage(error);
        this.isLoading = false;
      },
    });
  }

  setQuantity(row: InstallationRow, event: Event): void {
    const value = Number((event.target as HTMLInputElement).value);
    row.quantity = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
    this.saved = false;
  }

  get coveredArea(): number {
    return this.rows.reduce((sum, row) => sum + Number(row.unit_area_m2) * row.quantity, 0);
  }

  get segmentLength(): number | null {
    if (this.canteiro?.segment_length_km !== null && this.canteiro?.segment_length_km !== undefined) return Number(this.canteiro.segment_length_km);
    return this.manualSegmentLengthKm;
  }

  get cp(): number | null { return this.segmentLength === null ? null : this.segmentLength / 100; }

  setManualSegmentLength(event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    this.manualSegmentLengthKm = raw === '' ? null : Number(raw);
    this.saved = false;
  }

  get landArea(): number {
    return this.coveredArea / 0.5;
  }

  get outputRows(): Array<{ code: string; name: string; quantity: number; area: number }> {
    const groups = new Map<string, { code: string; name: string; quantity: number; area: number }>();
    for (const row of this.rows) {
      if (!row.quantity) continue;
      const current = groups.get(row.container_code) ?? {
        code: row.container_code, name: row.container_description, quantity: 0, area: 0,
      };
      current.quantity += row.quantity;
      current.area += row.quantity * Number(row.unit_area_m2);
      groups.set(row.container_code, current);
    }
    return [...groups.values()];
  }

  rowArea(row: InstallationRow): number { return row.quantity * Number(row.unit_area_m2); }

  format(value: number | string | null | undefined, digits = 3): string {
    if (value === null || value === undefined || value === '') return '—';
    return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value));
  }

  save(): void {
    if (!this.canteiro || this.isSaving) return;
    this.isSaving = true;
    this.error = null;
    const installations: ApiCanteiroInstallation[] = this.rows.map(row => ({
      catalog_installation_id: row.id,
      installation_code: row.code,
      installation_name: row.name,
      container_code: row.container_code,
      container_description: row.container_description,
      unit_area_m2: row.unit_area_m2,
      quantity: row.quantity,
      position: row.position,
    }));
    this.canteiroService.save(this.budgetId, {
      manual_segment_length_km: this.manualSegmentLengthKm === null ? null : String(this.manualSegmentLengthKm),
      installations,
    }).pipe(refreshView(this.cdr)).subscribe({
      next: canteiro => {
        this.canteiro = canteiro;
        this.isSaving = false;
        this.saved = true;
      },
      error: (error: unknown) => {
        this.isSaving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}
