import {
  Component,
  DestroyRef,
  OnInit,
  inject
} from '@angular/core';

import {
  NgTemplateOutlet
} from '@angular/common';

import {
  takeUntilDestroyed
} from '@angular/core/rxjs-interop';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import {
  ActivatedRoute,
  RouterLink
} from '@angular/router';

import {
  Observable,
  Subject,
  debounceTime,
  distinctUntilChanged,
  of,
  switchMap,
  catchError,
  map
} from 'rxjs';

import {
  apiErrorMessage
} from '../../../core/api/api-error';

import {
  BudgetQuotationList,
  IndexSeriesOption,
  QuotationList,
  QuotationLocationOption,
  QuotationRow,
  QuotationStatus
} from '../../../models/quotation.models';

import {
  Material
} from '../../../models/material.model';

import {
  MaterialService
} from '../../../services/material.service';

import {
  QUOTATION_STATUS_LABEL,
  QuotationService
} from '../../../services/quotation.service';


/** Material escolhido no formulário (catálogo SICRO do pricebook). */
interface MaterialChoice {
  code: string;
  description: string;
  unit: string;
}


function today(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
}


/** Preço digitado com vírgula ou ponto → "123.45". */
export function normalizePrice(value: string): string {
  const text = value.trim().replace(/\s/g, '');
  const normalized = text.includes(',')
    ? text.replace(/\./g, '').replace(',', '.')
    : text;
  return normalized;
}


/*
 * Cotação de materiais (UC8).
 *
 * As cotações dos fornecedores ficam no budget-engine. O preço cotado é
 * reajustado até a data-base pela série de índices da cotação (IGP-DI
 * por padrão) e comparado com o preço SICRO; tudo é calculado no
 * backend. Com ?orcamento=<id>, a comparação usa a UF e a data-base do
 * orçamento e a tela mostra a pesquisa de preços dele.
 */
@Component({
  selector: 'app-materials-quotation-page',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    ReactiveFormsModule,
    RouterLink
  ],
  templateUrl: './materials-quotation-page.component.html',
  styleUrl: './materials-quotation-page.component.scss'
})
export class MaterialsQuotationPageComponent implements OnInit {

  private readonly route = inject(ActivatedRoute);

  private readonly quotationService = inject(QuotationService);

  private readonly materialService = inject(MaterialService);

  private readonly destroyRef = inject(DestroyRef);

  readonly statusLabel = QUOTATION_STATUS_LABEL;

  readonly statuses: QuotationStatus[] = ['VALID', 'DRAFT', 'EXPIRED', 'CANCELLED'];


  // ==========================================================
  // CONTEXTO: orçamento (opcional) e base da comparação
  // ==========================================================

  budgetId: number | null = null;

  budget: BudgetQuotationList | null = null;

  budgetLoading = false;

  budgetError = '';

  ufs: string[] = [];

  dataBases: string[] = [];

  readonly compareUf = new FormControl('', { nonNullable: true });

  readonly compareDataBase = new FormControl('', { nonNullable: true });


  // ==========================================================
  // LISTA
  // ==========================================================

  list: QuotationList | null = null;

  listLoading = false;

  listError = '';

  actionError = '';

  readonly search = new FormControl('', { nonNullable: true });

  readonly statusFilter = new FormControl<QuotationStatus | ''>('', { nonNullable: true });


  // ==========================================================
  // FORMULÁRIO
  // ==========================================================

  formOpen = false;

  saving = false;

  formError = '';

  locations: QuotationLocationOption[] = [];

  indexOptions: IndexSeriesOption[] = [];

  optionsError = '';

  material: MaterialChoice | null = null;

  readonly materialSearch = new FormControl('', { nonNullable: true });

  materialSuggestions: MaterialChoice[] = [];

  materialSearching = false;

  showSuggestions = false;

  activeSuggestion = -1;

  readonly form = new FormGroup({
    locationId: new FormControl<number | null>(null, Validators.required),
    quotedAt: new FormControl(today(), { nonNullable: true, validators: Validators.required }),
    validUntil: new FormControl('', { nonNullable: true }),
    unitPrice: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\s*\d[\d.]*(,\d+)?\s*$|^\s*\d+(\.\d+)?\s*$/)]
    }),
    unit: new FormControl('', { nonNullable: true }),
    // Conversão de unidades: unidades cotadas por unidade do SICRO.
    conversionFactor: new FormControl('', {
      nonNullable: true,
      validators: [Validators.pattern(/^\s*$|^\s*\d[\d.]*(,\d+)?\s*$|^\s*\d+(\.\d+)?\s*$/)]
    }),
    indexId: new FormControl<number | null>(null),
    sourceDocument: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true })
  });

  private readonly reload$ = new Subject<void>();


  ngOnInit(): void {
    const budgetParam = Number(this.route.snapshot.queryParamMap.get('orcamento'));
    this.budgetId = Number.isInteger(budgetParam) && budgetParam > 0 ? budgetParam : null;

    this.reload$
      .pipe(
        debounceTime(0),
        switchMap(() => {
          this.listLoading = true;
          this.listError = '';
          return this.quotationService.list({
            search: this.search.value,
            status: this.statusFilter.value,
            uf: this.compareUf.value,
            dataBase: this.compareDataBase.value
          }).pipe(
            catchError(error => {
              this.listError = apiErrorMessage(error);
              return of(null);
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(list => {
        this.listLoading = false;
        if (list) {
          this.list = list;
        }
      });

    this.search.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.statusFilter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.reload());

    this.materialSearch.valueChanges
      .pipe(
        debounceTime(300),
        map(term => term.trim()),
        distinctUntilChanged(),
        switchMap(term => this.searchMaterials(term)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(suggestions => {
        this.materialSearching = false;
        this.materialSuggestions = suggestions;
        this.activeSuggestion = suggestions.length ? 0 : -1;
      });

    if (this.budgetId) {
      this.loadBudget();
    } else {
      this.loadCompareOptions();
    }
  }


  // ==========================================================
  // CARGAS
  // ==========================================================

  reload(): void {
    this.reload$.next();
  }


  /** Pesquisa do orçamento; define a UF e a data-base da comparação. */
  loadBudget(): void {
    if (!this.budgetId) {
      return;
    }

    this.budgetLoading = true;
    this.budgetError = '';

    this.quotationService
      .budgetQuotations(this.budgetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: budget => {
          const first = this.budget === null;
          this.budgetLoading = false;
          this.budget = budget;
          if (first) {
            this.compareUf.setValue(budget.uf);
            this.compareDataBase.setValue(budget.dataBase);
            this.reload();
          }
        },
        error: error => {
          this.budgetLoading = false;
          this.budgetError = apiErrorMessage(error);
        }
      });
  }


  /** Sem orçamento: UFs e datas-base dos preços de materiais carregados. */
  private loadCompareOptions(): void {
    this.materialService
      .loadFilterOptions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: options => {
          this.ufs = options.ufs;
          this.dataBases = options.referenceDates;
          this.compareUf.setValue(options.ufs[0] ?? '');
          this.compareDataBase.setValue(options.referenceDates[0] ?? '');
          this.reload();
        },
        error: () => this.reload()
      });
  }


  changeComparison(): void {
    this.reload();
  }


  private searchMaterials(term: string): Observable<MaterialChoice[]> {
    if (term.length < 2) {
      this.materialSearching = false;
      return of([]);
    }

    this.materialSearching = true;
    return this.materialService
      .search({ searchTerm: term, uf: '', referenceDate: '' }, 0, 30)
      .pipe(
        map(page => uniqueMaterials(page.items).slice(0, 10)),
        catchError(() => of([]))
      );
  }


  // ==========================================================
  // FORMULÁRIO
  // ==========================================================

  openForm(): void {
    this.formOpen = true;
    this.formError = '';

    if (!this.locations.length || !this.indexOptions.length) {
      this.optionsError = '';
      this.quotationService
        .locationOptions()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: locations => (this.locations = locations),
          error: error => (this.optionsError = apiErrorMessage(error))
        });
      this.quotationService
        .indexOptions()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: options => {
            this.indexOptions = options;
            if (this.form.controls.indexId.value === null) {
              this.form.controls.indexId.setValue(options.find(item => item.isDefault)?.id ?? null);
            }
          },
          error: error => (this.optionsError = apiErrorMessage(error))
        });
    }
  }


  closeForm(): void {
    this.formOpen = false;
    this.resetForm();
  }


  private resetForm(): void {
    const indexId = this.indexOptions.find(item => item.isDefault)?.id ?? null;
    this.form.reset({
      locationId: null,
      quotedAt: today(),
      validUntil: '',
      unitPrice: '',
      unit: '',
      conversionFactor: '',
      indexId,
      sourceDocument: '',
      notes: ''
    });
    this.material = null;
    this.materialSearch.setValue('', { emitEvent: false });
    this.materialSuggestions = [];
    this.formError = '';
  }


  onMaterialFocus(): void {
    this.showSuggestions = true;
  }


  onMaterialBlur(): void {
    this.showSuggestions = false;
  }


  onMaterialKeydown(event: KeyboardEvent): void {
    if (!this.materialSuggestions.length) {
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.activeSuggestion = (this.activeSuggestion + 1) % this.materialSuggestions.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeSuggestion =
        (this.activeSuggestion - 1 + this.materialSuggestions.length) % this.materialSuggestions.length;
    } else if (event.key === 'Enter' && this.activeSuggestion >= 0) {
      event.preventDefault();
      this.selectMaterial(this.materialSuggestions[this.activeSuggestion]);
    }
  }


  selectMaterial(material: MaterialChoice): void {
    this.material = material;
    this.materialSearch.setValue(`${material.code} — ${material.description}`, { emitEvent: false });
    this.showSuggestions = false;
    if (!this.form.controls.unit.value) {
      this.form.controls.unit.setValue(material.unit);
    }
  }


  submit(): void {
    this.form.markAllAsTouched();

    if (!this.material) {
      this.formError = 'Busque e escolha o material no catálogo SICRO.';
      return;
    }
    if (this.form.invalid) {
      this.formError = 'Confira os campos destacados.';
      return;
    }

    const value = this.form.getRawValue();
    this.saving = true;
    this.formError = '';

    this.quotationService
      .create({
        supplier_location_id: value.locationId as number,
        material_code: this.material.code,
        quoted_at: value.quotedAt,
        valid_until: value.validUntil || null,
        unit_price: normalizePrice(value.unitPrice),
        unit: value.unit.trim() || undefined,
        source_document: value.sourceDocument.trim(),
        notes: value.notes.trim(),
        adjustment_index_id: value.indexId ?? undefined,
        unit_conversion_factor: value.conversionFactor.trim()
          ? normalizePrice(value.conversionFactor)
          : null
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving = false;
          this.closeForm();
          this.reload();
        },
        error: error => {
          this.saving = false;
          this.formError = apiErrorMessage(error);
        }
      });
  }


  // ==========================================================
  // AÇÕES
  // ==========================================================

  isInBudget(row: QuotationRow): boolean {
    return !!this.budget?.rows.some(link => link.quotationId === row.id);
  }


  canAddToBudget(row: QuotationRow): boolean {
    return !!this.budget && !this.budget.finalized && row.status === 'VALID' && !this.isInBudget(row);
  }


  addToBudget(row: QuotationRow): void {
    if (!this.budgetId) {
      return;
    }
    this.runAction(this.quotationService.addToBudget(this.budgetId, row.id), true);
  }


  removeFromBudget(linkId: number): void {
    if (!this.budgetId) {
      return;
    }
    this.runAction(this.quotationService.removeFromBudget(this.budgetId, linkId), true);
  }


  invalidate(row: QuotationRow): void {
    if (!confirm(`Cancelar a cotação de ${row.materialCode} de ${row.supplier}?`)) {
      return;
    }
    this.runAction(this.quotationService.setStatus(row.id, 'CANCELLED'), false);
  }


  remove(row: QuotationRow): void {
    if (!confirm(`Excluir a cotação de ${row.materialCode} de ${row.supplier}?`)) {
      return;
    }
    this.runAction(this.quotationService.delete(row.id), false);
  }


  private runAction(action: Observable<unknown>, budgetChanged: boolean): void {
    this.actionError = '';
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        if (budgetChanged) {
          this.loadBudget();
        }
        this.reload();
      },
      error: error => (this.actionError = apiErrorMessage(error))
    });
  }


  // ==========================================================
  // EXIBIÇÃO
  // ==========================================================

  /** Unidade cotada ≠ unidade do SICRO: pede a conversão. */
  get needsConversion(): boolean {
    const unit = this.form.controls.unit.value.trim().toLowerCase().replace('3', '³').replace('2', '²');
    const base = (this.material?.unit ?? '').trim().toLowerCase();
    return !!this.material && !!unit && unit !== base && !this.form.controls.conversionFactor.value.trim();
  }

  get rows(): QuotationRow[] {
    return this.list?.rows ?? [];
  }


  get compareLabel(): string {
    return this.list?.reference || '';
  }


  /** "MM/AAAA" para os selects de data-base. */
  monthLabel(value: string): string {
    const [year, month] = value.split('-');
    return `${month}/${year}`;
  }


  directionLabel(direction: string | null): string {
    return direction === 'above' ? 'acima do SICRO' : direction === 'below' ? 'abaixo do SICRO' : 'igual ao SICRO';
  }
}


function uniqueMaterials(items: Material[]): MaterialChoice[] {
  const seen = new Map<string, MaterialChoice>();
  for (const item of items) {
    if (!seen.has(item.code)) {
      seen.set(item.code, { code: item.code, description: item.description, unit: item.unit });
    }
  }
  return [...seen.values()];
}
