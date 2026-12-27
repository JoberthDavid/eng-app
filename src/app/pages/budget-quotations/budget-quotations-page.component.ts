import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { LowerCasePipe, UpperCasePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { formatDate, formatMoney, formatUnitPrice, normalizeDecimal } from '../../core/format/format';
import {
  ApiAbcInputItem,
  ApiInputSubstitution,
  ApiInputSubstitutionChanges,
  ApiSubstitutionGroup,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

export interface QuotationTab {
  group: ApiSubstitutionGroup;
  /** Valor de ?aba= na URL. */
  slug: string;
  label: string;
  /** Texto do botão de novo insumo. */
  newLabel: string;
  /** Rótulo do item do SICRO no formulário e na tabela. */
  itemLabel: string;
}

export const QUOTATION_TABS: readonly QuotationTab[] = [
  { group: 'EQ', slug: 'equipamentos', label: 'Equipamentos', newLabel: 'Novo equipamento', itemLabel: 'Equipamento' },
  { group: 'MA', slug: 'materiais', label: 'Materiais', newLabel: 'Novo material', itemLabel: 'Material' },
  { group: 'MO', slug: 'mao-de-obra', label: 'Mão de obra', newLabel: 'Nova mão de obra', itemLabel: 'Mão de obra' },
  {
    group: 'AX',
    slug: 'atividades-auxiliares',
    label: 'Atividades auxiliares',
    newLabel: 'Nova atividade auxiliar',
    itemLabel: 'Atividade auxiliar',
  },
];

/** Formulário de novo insumo (ou da cotação em edição). */
interface SubstitutionForm {
  sicroCode: string;
  sicroDescription: string;
  sicroUnit: string;
  code: string;
  description: string;
  value: string;
  productiveValue: string;
  unproductiveValue: string;
  supplier: string;
  quotedAt: string;
  sourceDocument: string;
  justification: string;
}

function emptyForm(): SubstitutionForm {
  return {
    sicroCode: '',
    sicroDescription: '',
    sicroUnit: '',
    code: '',
    description: '',
    value: '',
    productiveValue: '',
    unproductiveValue: '',
    supplier: '',
    quotedAt: '',
    sourceDocument: '',
    justification: '',
  };
}

/**
 * Cotações do orçamento (orcamentos/:budgetId/cotacoes).
 *
 * Uma aba por grupo: equipamentos, materiais, mão de obra e atividades
 * auxiliares. Cada aba cria um insumo novo que substitui, em todo o
 * orçamento (inclusive dentro das auxiliares), o item do SICRO indicado.
 * A atividade auxiliar substituída entra com preço unitário fechado.
 *
 * Os insumos que o orçamento usa vêm da curva ABC de insumos: cada um tem
 * "Substituir", que abre o formulário com o item já indicado.
 */
@Component({
  selector: 'app-budget-quotations-page',
  imports: [IconComponent, FormsModule, LowerCasePipe, RouterLink, UpperCasePipe],
  templateUrl: './budget-quotations-page.component.html',
  styleUrl: './budget-quotations-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetQuotationsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(BudgetApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId = this.route.snapshot.paramMap.get('budgetId') ?? '';
  readonly tabs = QUOTATION_TABS;
  readonly formatUnitPrice = formatUnitPrice;
  readonly formatMoney = formatMoney;
  readonly formatDate = formatDate;

  readonly tab = signal<QuotationTab>(
    QUOTATION_TABS.find((tab) => tab.slug === this.route.snapshot.queryParamMap?.get('aba')) ?? QUOTATION_TABS[0],
  );
  readonly items = signal<ApiInputSubstitution[]>([]);
  readonly finalized = signal(false);
  /** Insumos do orçamento por grupo (curva ABC); null enquanto não chega. */
  readonly usedInputs = signal<Record<string, ApiAbcInputItem[]> | null>(null);
  readonly usedError = signal('');

  readonly tabItems = computed(() => this.items().filter((item) => item.group === this.tab().group));
  readonly tabUsed = computed(() => this.usedInputs()?.[this.tab().group] ?? []);
  /** Item do SICRO -> cotação que o substitui. */
  readonly bySicroCode = computed(() => new Map(this.items().map((item) => [item.sicro_code, item])));

  loading = true;
  saving = false;
  error = '';
  message = '';

  /** Formulário aberto: null fechado; editingId null é cotação nova. */
  formOpen = false;
  editingId: number | null = null;
  form: SubstitutionForm = emptyForm();

  /** Sem /me ainda (ou nos testes), mostra; o gateway confere de novo. */
  get canEdit(): boolean {
    return !this.finalized() && (!this.auth.user() || this.auth.can('budget-engine/criar-substituicao-insumo'));
  }

  get canReadUsed(): boolean {
    return !this.auth.user() || this.auth.can('budget-engine/curva-abc-insumos');
  }

  get isEquipment(): boolean {
    return this.tab().group === 'EQ';
  }

  get canSubmit(): boolean {
    const form = this.form;
    const values = this.isEquipment
      ? form.productiveValue.trim() !== '' && form.unproductiveValue.trim() !== ''
      : form.value.trim() !== '';
    return !this.saving && form.sicroCode.trim() !== '' && form.description.trim() !== '' && values;
  }

  ngOnInit(): void {
    this.load();
    if (this.canReadUsed) {
      this.loadUsed();
    }
  }

  load(): void {
    this.api.listInputSubstitutions(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.items.set(sortItems(response.results));
        this.finalized.set(response.budget_status === 'FINALIZED');
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  loadUsed(): void {
    this.api.abcInputs(Number(this.budgetId)).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        const groups: Record<string, ApiAbcInputItem[]> = {};
        for (const group of response.curve?.groups ?? []) {
          groups[group.group] = [...group.items].sort((a, b) => a.code.localeCompare(b.code));
        }
        this.usedInputs.set(groups);
        if (!response.curve) {
          this.usedError.set('Alguma composição não se calcula: a lista dos insumos do orçamento não está completa.');
        }
      },
      error: (error) => {
        this.usedInputs.set({});
        this.usedError.set(`Insumos do orçamento indisponíveis: ${apiErrorMessage(error)}`);
      },
    });
  }

  selectTab(tab: QuotationTab): void {
    if (tab === this.tab()) {
      return;
    }
    this.tab.set(tab);
    this.closeForm();
    this.message = this.error = '';
    void this.router.navigate([], { relativeTo: this.route, queryParams: { aba: tab.slug }, replaceUrl: true });
  }

  /** "Novo …": formulário vazio; "Substituir" na lista: com o item indicado. */
  openNew(used?: ApiAbcInputItem): void {
    this.editingId = null;
    this.form = emptyForm();
    if (used) {
      this.form.sicroCode = used.code;
      this.form.sicroDescription = used.description;
      this.form.sicroUnit = used.unit;
    }
    this.formOpen = true;
    this.message = this.error = '';
  }

  openEdit(item: ApiInputSubstitution): void {
    this.editingId = item.id;
    this.form = {
      sicroCode: item.sicro_code,
      sicroDescription: item.sicro_description,
      sicroUnit: item.sicro_unit,
      code: item.code,
      description: item.description,
      value: item.value ?? '',
      productiveValue: item.productive_value ?? '',
      unproductiveValue: item.unproductive_value ?? '',
      supplier: item.supplier,
      quotedAt: item.quoted_at ?? '',
      sourceDocument: item.source_document,
      justification: item.justification,
    };
    this.formOpen = true;
    this.message = this.error = '';
  }

  closeForm(): void {
    this.formOpen = false;
    this.editingId = null;
  }

  submit(): void {
    if (!this.canSubmit) {
      return;
    }
    const changes = this.changes();
    if (this.editingId !== null) {
      this.run(this.api.updateInputSubstitution(this.editingId, changes), (updated) => {
        this.items.update((list) => sortItems(list.map((row) => (row.id === updated.id ? updated : row))));
        this.message = `${updated.code} alterado.`;
        this.closeForm();
      });
      return;
    }
    const form = this.form;
    this.run(
      this.api.createInputSubstitution(this.budgetId, {
        ...changes,
        description: form.description.trim(),
        group: this.tab().group,
        sicro_code: form.sicroCode.trim(),
        sicro_description: form.sicroDescription.trim(),
        sicro_unit: form.sicroUnit.trim(),
      }),
      (created) => {
        this.items.update((list) => sortItems([...list, created]));
        this.message = `${created.code} substitui ${created.sicro_code} em todo o orçamento.`;
        this.closeForm();
      },
    );
  }

  remove(item: ApiInputSubstitution): void {
    this.dialog
      .confirm(`${item.sicro_code} volta ao SICRO em todo o orçamento, sem ${item.code}?`, {
        danger: true,
        confirmLabel: 'Voltar ao SICRO',
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          return this.api.deleteInputSubstitution(item.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.items.update((list) => list.filter((row) => row.id !== item.id));
          this.message = `${item.sicro_code} voltou ao SICRO.`;
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }

  /** Valor da cotação na tabela: equipamento mostra produtiva e improdutiva. */
  valueText(item: ApiInputSubstitution): string {
    if (item.source === 'ASPHALT') {
      return 'Calculado (materiais asfálticos)';
    }
    return item.group === 'EQ'
      ? `${formatUnitPrice(item.productive_value)} / ${formatUnitPrice(item.unproductive_value)}`
      : formatUnitPrice(item.value);
  }

  /** Preço do insumo no orçamento (curva ABC). */
  usedPrice(item: ApiAbcInputItem): string {
    if (item.productive_price !== null || item.unproductive_price !== null) {
      return `${formatUnitPrice(item.productive_price)} / ${formatUnitPrice(item.unproductive_price)}`;
    }
    return formatUnitPrice(item.unit_price);
  }

  /** A curva ABC mostra o código novo na linha do insumo substituído. */
  replacement(item: ApiAbcInputItem): ApiInputSubstitution | undefined {
    return this.bySicroCode().get(item.code) ?? this.items().find((row) => row.code === item.code);
  }

  private changes(): ApiInputSubstitutionChanges {
    const form = this.form;
    const decimal = (value: string) => (value.trim() === '' ? null : normalizeDecimal(value));
    return {
      code: form.code.trim(),
      description: form.description.trim(),
      value: this.isEquipment ? null : decimal(form.value),
      productive_value: this.isEquipment ? decimal(form.productiveValue) : null,
      unproductive_value: this.isEquipment ? decimal(form.unproductiveValue) : null,
      supplier: form.supplier.trim(),
      quoted_at: form.quotedAt || null,
      source_document: form.sourceDocument.trim(),
      justification: form.justification.trim(),
    };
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

function sortItems(items: ApiInputSubstitution[]): ApiInputSubstitution[] {
  return items.sort((a, b) => a.sicro_code.localeCompare(b.sicro_code));
}
