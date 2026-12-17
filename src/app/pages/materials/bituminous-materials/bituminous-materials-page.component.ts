import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';

import { apiErrorMessage } from '../../../core/api/api-error';

import {
  ApiAsphaltConfigInput,
  ApiAsphaltMaterial,
  ApiAsphaltOrigin,
  ApiAsphaltOriginPrice,
  ApiAsphaltRouteInput,
  ApiBudgetAsphaltMaterials,
  ApiTransportVia,
} from '../../../core/integrations/budget/budget-api.models';

import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { QuotationService } from '../../../services/quotation.service';
import { IndexSeriesOption } from '../../../models/quotation.models';

import {
  VIAS,
  kmValue,
} from '../../budget-transports/budget-transports-page.component';
import { AuthService } from '../../../core/auth/auth.service';
import { formatNumber } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';

type KmField = 'km_ln' | 'km_rp' | 'km_pv' | 'km_fo';

type KmDraft = Record<KmField, string>;

/** Uma linha da tabela: um material numa origem. */
export interface AsphaltRow {
  material: ApiAsphaltMaterial;
  origin: ApiAsphaltOrigin;
  price: ApiAsphaltOriginPrice;
  first: boolean;
  span: number;
}

function kmText(value: string | undefined): string {
  const number = Number(value ?? 0);
  return number ? formatNumber(number, 0, 3, { grouping: false }) : '';
}

/** "2023-05-01" → "05/2023". */
export function monthLabel(value: string | null | undefined): string {
  if (!value) {
    return '—';
  }
  const [year, month] = value.split('-');
  return `${month}/${year}`;
}

/**
 * Materiais asfálticos do orçamento (UC11): preço posto na obra de cada
 * material SICRO por refinaria ou distribuidora. O budget-engine faz todas
 * as contas (preço ANP reajustado, ICMS "por dentro" da UF da origem e
 * BDI sobre preço e frete); a tela só escolhe o BDI e a série e informa os
 * km de cada origem até a obra.
 *
 * Abre por orcamentos/:budgetId/materiais-asfalticos ou
 * materiais-asfalticos?orcamento=<id>.
 */
@Component({
  selector: 'app-bituminous-materials',
  imports: [RouterLink, FormsModule],
  templateUrl: './bituminous-materials-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './bituminous-materials-page.component.scss',
})
export class BituminousMaterialsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  private readonly api = inject(BudgetApiService);

  private readonly quotations = inject(QuotationService);

  readonly budgetId: number | null = (() => {
    const value = Number(
      this.route.snapshot.paramMap.get('budgetId') ??
        this.route.snapshot.queryParamMap.get('orcamento'),
    );
    return Number.isInteger(value) && value > 0 ? value : null;
  })();

  readonly vias = VIAS;

  readonly format = formatNumber;

  readonly monthLabel = monthLabel;

  readonly data = signal<ApiBudgetAsphaltMaterials | null>(null);

  readonly search = signal('');

  readonly onlyAdopted = signal(false);

  indexOptions: IndexSeriesOption[] = [];

  loading = true;

  loadError = '';

  saving = false;

  actionError = '';

  message = '';

  /** Formulário do BDI, série e destino. */
  config = { budget_bdi_id: '', adjustment_index_id: '', destination: '' };

  /** km em edição, por origem. */
  drafts = new Map<number, KmDraft>();

  dirty = new Set<number>();

  /** Material com o detalhe do frete aberto: "código|origem". */
  expanded: string | null = null;

  readonly rows = computed<AsphaltRow[]>(() => {
    const data = this.data();
    if (!data) {
      return [];
    }
    const origins = new Map(data.origins.map((origin) => [origin.id, origin]));
    const term = this.search().trim().toLowerCase();
    const rows: AsphaltRow[] = [];

    for (const material of data.materials) {
      let prices = material.origins.filter((price) =>
        origins.has(price.origin_id),
      );
      if (this.onlyAdopted()) {
        prices = prices.filter((price) => price.adopted);
      }
      if (term) {
        const materialMatch = `${material.code} ${material.description}`
          .toLowerCase()
          .includes(term);
        prices = prices.filter((price) => {
          const origin = origins.get(price.origin_id) as ApiAsphaltOrigin;
          return (
            materialMatch ||
            `${origin.name} ${origin.municipality} ${origin.uf}`
              .toLowerCase()
              .includes(term)
          );
        });
      }
      prices.forEach((price, index) =>
        rows.push({
          material,
          origin: origins.get(price.origin_id) as ApiAsphaltOrigin,
          price,
          first: index === 0,
          span: prices.length,
        }),
      );
    }
    return rows;
  });

  readonly materialCount = computed(
    () => new Set(this.rows().map((row) => row.material.code)).size,
  );

  readonly adoptedCount = computed(
    () => this.rows().filter((row) => row.price.adopted).length,
  );

  ngOnInit(): void {
    this.quotations.indexOptions().pipe(refreshView(this.cdr)).subscribe({
      next: (options) => (this.indexOptions = options),
      error: () => (this.indexOptions = []),
    });
    this.load();
  }

  load(): void {
    if (!this.budgetId) {
      this.loading = false;
      return;
    }
    this.loading = true;
    this.loadError = '';
    this.api.getAsphaltMaterials(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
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
    return this.data()?.budget_status === 'FINALIZED';
  }

  /** Só consulta: orçamento finalizado ou grupo sem permissão de gravar (Revisor). */
  get readOnly(): boolean {
    return (
      this.isFinalized ||
      !this.auth.allows('budget-engine/atualizar-materiais-asfalticos')
    );
  }

  get configDirty(): boolean {
    const current = this.data()?.config;
    if (!current) {
      return false;
    }
    return (
      this.config.budget_bdi_id !== String(current.budget_bdi_id ?? '') ||
      this.config.adjustment_index_id !==
        String(current.adjustment_index_id ?? '') ||
      this.config.destination.trim() !== current.destination
    );
  }

  kmField(via: ApiTransportVia): KmField {
    return `km_${via.toLowerCase()}` as KmField;
  }

  draft(origin: ApiAsphaltOrigin): KmDraft {
    let draft = this.drafts.get(origin.id);
    if (!draft) {
      draft = {
        km_ln: kmText(origin.km_ln),
        km_rp: kmText(origin.km_rp),
        km_pv: kmText(origin.km_pv),
        km_fo: kmText(origin.km_fo),
      };
      this.drafts.set(origin.id, draft);
    }
    return draft;
  }

  kmInvalid(origin: ApiAsphaltOrigin, via: ApiTransportVia): boolean {
    return kmValue(this.draft(origin)[this.kmField(via)]) === null;
  }

  touch(origin: ApiAsphaltOrigin): void {
    this.dirty.add(origin.id);
    this.message = '';
  }

  get invalidDrafts(): boolean {
    for (const id of this.dirty) {
      const draft = this.drafts.get(id);
      if (
        draft &&
        VIAS.some(({ via }) => kmValue(draft[this.kmField(via)]) === null)
      ) {
        return true;
      }
    }
    return false;
  }

  materialsOf(origin: ApiAsphaltOrigin): string {
    return origin.material_codes.length
      ? origin.material_codes.join(', ')
      : 'Todos';
  }

  totalKm(price: ApiAsphaltOriginPrice): string {
    return price.freight_lines
      .reduce((sum, line) => sum + Number(line.km), 0)
      .toString();
  }

  rowKey(row: AsphaltRow): string {
    return `${row.material.code}|${row.origin.id}`;
  }

  toggle(row: AsphaltRow): void {
    const key = this.rowKey(row);
    this.expanded = this.expanded === key ? null : key;
  }

  updateSearch(value: string): void {
    this.search.set(value);
  }

  clearSearch(): void {
    this.search.set('');
  }

  // ==========================================================
  // AÇÕES
  // ==========================================================

  saveConfig(): void {
    if (!this.budgetId || !this.configDirty) {
      return;
    }
    const changes: ApiAsphaltConfigInput = {
      budget_bdi_id: this.config.budget_bdi_id
        ? Number(this.config.budget_bdi_id)
        : null,
      adjustment_index_id: this.config.adjustment_index_id
        ? Number(this.config.adjustment_index_id)
        : null,
      destination: this.config.destination.trim(),
    };
    this.run(
      this.api.updateAsphaltConfig(this.budgetId, changes),
      'BDI, reajuste e destino gravados.',
    );
  }

  saveRoutes(): void {
    if (!this.budgetId || this.dirty.size === 0 || this.invalidDrafts) {
      return;
    }
    const routes: ApiAsphaltRouteInput[] = [...this.dirty].map((id) => {
      const draft = this.drafts.get(id) as KmDraft;
      return {
        origin_id: id,
        km_ln: kmValue(draft.km_ln) as string,
        km_rp: kmValue(draft.km_rp) as string,
        km_pv: kmValue(draft.km_pv) as string,
        km_fo: kmValue(draft.km_fo) as string,
      };
    });
    this.run(
      this.api.saveAsphaltRoutes(this.budgetId, routes),
      `Distâncias de ${routes.length} origem(ns) gravadas.`,
    );
  }

  private run(
    request: Observable<ApiBudgetAsphaltMaterials>,
    message: string,
  ): void {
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

  private apply(data: ApiBudgetAsphaltMaterials): void {
    this.data.set(data);
    this.config = {
      budget_bdi_id: String(data.config.budget_bdi_id ?? ''),
      adjustment_index_id: String(data.config.adjustment_index_id ?? ''),
      destination: data.config.destination,
    };
    this.drafts.clear();
    this.dirty.clear();
  }
}
