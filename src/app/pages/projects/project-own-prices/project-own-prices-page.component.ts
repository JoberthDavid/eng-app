import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { formatDate, formatNumber, formatUnitPrice, normalizeDecimal } from '../../../core/format/format';
import {
  ApiOwnItemPriceInput,
  ApiOwnItemWithPrice,
} from '../../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../../core/view/refresh-view';
import { IndexSeriesOption } from '../../../models/quotation.models';
import { QuotationService } from '../../../services/quotation.service';
import { OWN_KIND_LABELS } from '../../own-items/own-items-page.component';
import { IconComponent } from '../../../components/icon/icon.component';

interface PriceDraft {
  price_date: string;
  index: string;
  value: string;
  productive: string;
  unproductive: string;
  source: string;
}

function editable(value: string | null): string {
  return value === null ? '' : formatNumber(value, 0, 4, { grouping: false });
}

function decimal(text: string): string | null {
  const value = normalizeDecimal(text);
  return value === '' ? null : value;
}

/**
 * Preços dos itens próprios no projeto (UC-19; /projetos/:id/itens-proprios).
 * O item é do domínio do projeto (dono ou equipe); o preço é deste projeto,
 * com data e série de reajuste (IGP-DI por padrão). Cada orçamento do
 * projeto leva o preço até a sua data-base.
 */
@Component({
  selector: 'app-project-own-prices-page',
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './project-own-prices-page.component.html',
  styleUrl: './project-own-prices-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectOwnPricesPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly quotations = inject(QuotationService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly projectId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly kindLabels = OWN_KIND_LABELS;
  readonly formatUnitPrice = formatUnitPrice;
  readonly formatDate = formatDate;

  readonly items = signal<ApiOwnItemWithPrice[]>([]);
  indexOptions: IndexSeriesOption[] = [];
  teamId: number | null = null;

  loading = true;
  saving = false;
  error = '';
  message = '';

  editingId: number | null = null;
  draft: PriceDraft = { price_date: '', index: '', value: '', productive: '', unproductive: '', source: '' };

  get canEdit(): boolean {
    return !this.auth.user() || this.auth.can('budget-engine/gravar-preco-item-proprio');
  }

  get pricedCount(): number {
    return this.items().filter((item) => item.price).length;
  }

  ngOnInit(): void {
    this.quotations.indexOptions().pipe(refreshView(this.cdr)).subscribe({
      next: (options) => (this.indexOptions = options),
      error: () => (this.indexOptions = []),
    });
    this.load();
  }

  load(): void {
    this.api.listProjectOwnItemPrices(this.projectId).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.items.set(response.items);
        this.teamId = response.team_id;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  indexLabel(id: number | null): string {
    if (id === null) {
      return 'IGP-DI (padrão)';
    }
    return this.indexOptions.find((option) => option.id === id)?.label ?? `Série ${id}`;
  }

  edit(item: ApiOwnItemWithPrice): void {
    const price = item.price;
    this.editingId = item.id;
    this.message = '';
    this.draft = {
      price_date: price?.price_date ?? new Date().toISOString().slice(0, 10),
      index: price?.adjustment_index_id ? String(price.adjustment_index_id) : '',
      value: editable(price?.value ?? null),
      productive: editable(price?.productive_value ?? null),
      unproductive: editable(price?.unproductive_value ?? null),
      source: price?.source ?? '',
    };
  }

  cancel(): void {
    this.editingId = null;
  }

  draftValid(item: ApiOwnItemWithPrice): boolean {
    const number = (text: string) => text.trim() !== '' && !Number.isNaN(Number(normalizeDecimal(text)));
    if (!this.draft.price_date) {
      return false;
    }
    return item.kind === 'EQ'
      ? number(this.draft.productive) && number(this.draft.unproductive)
      : number(this.draft.value);
  }

  save(item: ApiOwnItemWithPrice): void {
    if (!this.draftValid(item)) {
      return;
    }
    const input: ApiOwnItemPriceInput = {
      price_date: this.draft.price_date,
      adjustment_index_id: this.draft.index ? Number(this.draft.index) : null,
      source: this.draft.source.trim(),
      ...(item.kind === 'EQ'
        ? { productive_value: decimal(this.draft.productive), unproductive_value: decimal(this.draft.unproductive) }
        : { value: decimal(this.draft.value) }),
    };
    this.run(this.api.saveOwnItemPrice(this.projectId, item.id, input), (saved) => {
      this.items.update((list) => list.map((row) => (row.id === saved.id ? saved : row)));
      this.editingId = null;
      this.message = `Preço de ${saved.code} gravado no projeto.`;
    });
  }

  removePrice(item: ApiOwnItemWithPrice): void {
    this.dialog
      .confirm(`Tirar o preço de ${item.code} deste projeto? Os orçamentos que o usam ficam sem valor para ele.`, {
        confirmLabel: 'Tirar preço',
        danger: true,
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          this.error = '';
          return this.api.deleteOwnItemPrice(this.projectId, item.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.items.update((list) => list.map((row) => (row.id === item.id ? { ...row, price: null } : row)));
          this.message = `${item.code} ficou sem preço no projeto.`;
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }

  private run<T>(request: Observable<T>, done: (result: T) => void): void {
    this.saving = true;
    this.error = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (result) => {
        this.saving = false;
        done(result);
      },
      error: (error) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}
