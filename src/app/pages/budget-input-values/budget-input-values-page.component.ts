import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { formatDate, formatPercent, formatUnitPrice, normalizeDecimal } from '../../core/format/format';
import {
  ApiBudgetInputValue,
  ApiInputClassification,
  ApiInputGroup,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

export const INPUT_GROUP_LABELS: Record<ApiInputGroup, string> = {
  MA: 'Material',
  MO: 'Mão de obra',
  EQ: 'Equipamento',
};

export const CLASSIFICATION_LABELS: Record<ApiInputClassification, string> = {
  '': '',
  PR: 'Produtivo',
  IM: 'Improdutivo',
};

/**
 * Valores de insumo do orçamento (13, passo 1; orcamentos/:budgetId/valores-insumo).
 * O orçamento guarda só os insumos cujo valor muda; o resto vem do SICRO.
 * O valor vale para todas as composições do orçamento. Material também
 * entra pela pesquisa de preços (Adotar); trocar o insumo por outro é em Cotações.
 */
@Component({
  selector: 'app-budget-input-values-page',
  imports: [IconComponent, FormsModule, RouterLink],
  templateUrl: './budget-input-values-page.component.html',
  styleUrl: './budget-input-values-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetInputValuesPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId = this.route.snapshot.paramMap.get('budgetId') ?? '';

  readonly groupLabels = INPUT_GROUP_LABELS;
  readonly classificationLabels = CLASSIFICATION_LABELS;
  readonly formatUnitPrice = formatUnitPrice;
  readonly formatDate = formatDate;

  readonly items = signal<ApiBudgetInputValue[]>([]);
  readonly finalized = signal(false);
  /** 13, passo 3: cópias do SICRO feitas na finalização (não listadas). */
  finalizationCopies = 0;
  readonly quotationCount = computed(() => this.items().filter((item) => item.source === 'QUOTATION').length);

  loading = true;
  saving = false;
  error = '';
  message = '';

  /** Formulário de novo valor. */
  code = '';
  group: ApiInputGroup = 'MA';
  classification: ApiInputClassification = '';
  value = '';
  description = '';
  unit = '';
  justification = '';

  /** Linha em edição. */
  editingId: number | null = null;
  editValue = '';
  editJustification = '';

  /** Sem /me ainda (ou nos testes), mostra; o gateway confere de novo. */
  get canEdit(): boolean {
    return !this.finalized() && (!this.auth.user() || this.auth.can('budget-engine/criar-valor-insumo'));
  }

  get canSubmit(): boolean {
    return (
      !this.saving &&
      this.code.trim() !== '' &&
      this.value.trim() !== '' &&
      (this.group !== 'EQ' || this.classification !== '')
    );
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.api.listInputValues(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.items.set(sortItems(response.results));
        this.finalized.set(response.budget_status === 'FINALIZED');
        this.finalizationCopies = response.finalization_copies ?? 0;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  changeGroup(group: ApiInputGroup): void {
    this.group = group;
    this.classification = group === 'EQ' ? 'PR' : '';
  }

  add(): void {
    if (!this.canSubmit) {
      return;
    }
    this.run(
      this.api.createInputValue(this.budgetId, {
        code: this.code.trim(),
        group: this.group,
        classification: this.classification,
        value: normalizeDecimal(this.value),
        description: this.description.trim(),
        unit: this.unit.trim(),
        justification: this.justification.trim(),
      }),
      (created) => {
        this.items.update((list) => sortItems([...list, created]));
        this.message = `${created.code} passa a valer ${formatUnitPrice(created.value)} no orçamento.`;
        this.code = this.value = this.description = this.unit = this.justification = '';
      },
    );
  }

  edit(item: ApiBudgetInputValue): void {
    this.editingId = item.id;
    this.editValue = item.value;
    this.editJustification = item.justification;
  }

  cancelEdit(): void {
    this.editingId = null;
  }

  save(item: ApiBudgetInputValue): void {
    this.run(
      this.api.updateInputValue(item.id, {
        value: normalizeDecimal(this.editValue),
        justification: this.editJustification,
      }),
      (updated) => {
        this.replace(updated);
        this.editingId = null;
        this.message = `${updated.code} alterado.`;
      },
    );
  }

  remove(item: ApiBudgetInputValue): void {
    this.dialog
      .confirm(`${item.code} volta ao valor do SICRO em todas as composições do orçamento?`, {
        danger: true,
        confirmLabel: 'Voltar ao SICRO',
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          return this.api.deleteInputValue(item.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.items.update((list) => list.filter((row) => row.id !== item.id));
          this.message = `${item.code} voltou ao valor do SICRO.`;
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }

  difference(item: ApiBudgetInputValue): string {
    return item.difference_percent === null ? '—' : formatPercent(item.difference_percent);
  }

  private replace(updated: ApiBudgetInputValue): void {
    this.items.update((list) => list.map((row) => (row.id === updated.id ? updated : row)));
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.saving = true;
    this.error = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (value) => {
        this.saving = false;
        done(value);
      },
      error: (error) => {
        this.saving = false;
        this.error = apiErrorMessage(error);
      },
    });
  }
}

const GROUP_ORDER: Record<ApiInputGroup, number> = { MA: 0, MO: 1, EQ: 2 };

function sortItems(items: ApiBudgetInputValue[]): ApiBudgetInputValue[] {
  return items.sort(
    (a, b) =>
      GROUP_ORDER[a.group] - GROUP_ORDER[b.group] ||
      a.code.localeCompare(b.code) ||
      a.classification.localeCompare(b.classification),
  );
}
