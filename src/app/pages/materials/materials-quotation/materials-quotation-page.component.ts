import {
  Component,
  DestroyRef,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  Observable,
  Subject,
  debounceTime,
  distinctUntilChanged,
  of,
  switchMap,
  catchError,
  map,
} from 'rxjs';

import { apiErrorMessage } from '../../../core/api/api-error';

import {
  BudgetQuotationList,
  BudgetQuotationRow,
  IndexSeriesOption,
  QuotationList,
  QuotationLocationOption,
  QuotationRow,
  QuotationStatus,
  TransportVia,
  UnitMassSuggestion,
  ViaKm,
} from '../../../models/quotation.models';

import { Material } from '../../../models/material.model';

import { MaterialService } from '../../../services/material.service';

import {
  QUOTATION_STATUS_LABEL,
  QuotationService,
  VIAS,
} from '../../../services/quotation.service';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { formatMonthYear, formatNumber, formatUnitPrice } from '../../../core/format/format';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../../core/view/refresh-view';
import { SupplierLocation } from '../../../models/occurrence.models';
import { QuotationNewLocationComponent } from './new-location/quotation-new-location.component';
import { IconComponent } from '../../../components/icon/icon.component';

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
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

/** "m3" → "m³", "T" → "t". */
export function normalizeUnit(value: string): string {
  return value.trim().toLowerCase().replace(/3$/, '³').replace(/2$/, '²');
}

/** Unidades de massa aceitas para a sugestão, em toneladas. */
const MASS_UNITS: Record<string, number> = { t: 1, kg: 0.001 };

/**
 * Fator sugerido (unidades cotadas por unidade do SICRO) a partir da massa
 * por unidade do SICRO: só quando a cotação é em massa (t, kg) e o SICRO
 * não. Ex.: areia em t, SICRO 1,5 t/m³ → 1,5; em kg → 1500.
 */
export function suggestedConversion(
  quotedUnit: string,
  mass: UnitMassSuggestion | null,
): number | null {
  if (!mass || !mass.consistent || mass.tonsPerUnit <= 0) {
    return null;
  }
  const quoted = MASS_UNITS[normalizeUnit(quotedUnit)];
  if (!quoted || MASS_UNITS[normalizeUnit(mass.unit)]) {
    return null;
  }
  return Number((mass.tonsPerUnit / quoted).toPrecision(12));
}

/** Fator para o campo do formulário: vírgula decimal, sem separador de milhar. */
function factorText(value: number): string {
  return formatNumber(value, 0, 6, { grouping: false });
}

/** Km: vazio, inteiro ou decimal com vírgula ou ponto. */
const KM_PATTERN = /^\s*$|^\s*\d+([.,]\d{1,3})?\s*$/;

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
  imports: [IconComponent, NgTemplateOutlet, ReactiveFormsModule, RouterLink, QuotationNewLocationComponent],
  templateUrl: './materials-quotation-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './materials-quotation-page.component.scss',
})
export class MaterialsQuotationPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  readonly formatNumber = formatNumber;

  private readonly auth = inject(AuthService);

  private readonly route = inject(ActivatedRoute);

  private readonly quotationService = inject(QuotationService);

  private readonly materialService = inject(MaterialService);

  private readonly destroyRef = inject(DestroyRef);

  private readonly dialog = inject(ConfirmDialogService);

  private readonly budgetApi = inject(BudgetApiService);

  readonly statusLabel = QUOTATION_STATUS_LABEL;

  readonly statuses: QuotationStatus[] = [
    'VALID',
    'DRAFT',
    'EXPIRED',
    'CANCELLED',
  ];

  // ==========================================================
  // CONTEXTO: orçamento (opcional) e base da comparação
  // ==========================================================

  budgetId: number | null = null;

  budget: BudgetQuotationList | null = null;

  budgetLoading = false;

  budgetError = '';

  /** 13, passo 1: valor adotado no orçamento, por vínculo de cotação. */
  adopted = new Map<number, string>();

  adoptNotice = '';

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

  readonly statusFilter = new FormControl<QuotationStatus | ''>('', {
    nonNullable: true,
  });

  // ==========================================================
  // FORMULÁRIO
  // ==========================================================

  formOpen = false;

  /** Painel "Novo fornecedor / local" aberto dentro do formulário (UC17). */
  newLocationOpen = false;

  saving = false;

  formError = '';

  locations: QuotationLocationOption[] = [];

  indexOptions: IndexSeriesOption[] = [];

  optionsError = '';

  material: MaterialChoice | null = null;

  readonly materialSearch = new FormControl('', { nonNullable: true });

  materialSuggestions: MaterialChoice[] = [];

  /** Massa por unidade do material no SICRO (sugestão da conversão). */
  massSuggestion: UnitMassSuggestion | null = null;

  /** Último fator preenchido pela sugestão; outro valor é do usuário. */
  private autoFactor = '';

  materialSearching = false;

  showSuggestions = false;

  activeSuggestion = -1;

  readonly form = new FormGroup({
    locationId: new FormControl<number | null>(null, Validators.required),
    quotedAt: new FormControl(today(), {
      nonNullable: true,
      validators: Validators.required,
    }),
    validUntil: new FormControl('', { nonNullable: true }),
    unitPrice: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^\s*\d[\d.]*(,\d+)?\s*$|^\s*\d+(\.\d+)?\s*$/),
      ],
    }),
    unit: new FormControl('', { nonNullable: true }),
    // Conversão de unidades: unidades cotadas por unidade do SICRO.
    conversionFactor: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.pattern(/^\s*$|^\s*\d[\d.]*(,\d+)?\s*$|^\s*\d+(\.\d+)?\s*$/),
      ],
    }),
    indexId: new FormControl<number | null>(null),
    sourceDocument: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
  });

  private readonly reload$ = new Subject<void>();

  ngOnInit(): void {
    const budgetParam = Number(
      this.route.snapshot.queryParamMap.get('orcamento'),
    );
    this.budgetId =
      Number.isInteger(budgetParam) && budgetParam > 0 ? budgetParam : null;

    this.reload$
      .pipe(
        debounceTime(0),
        switchMap(() => {
          this.listLoading = true;
          this.listError = '';
          return this.quotationService
            .list({
              search: this.search.value,
              status: this.statusFilter.value,
              uf: this.compareUf.value,
              dataBase: this.compareDataBase.value,
            })
            .pipe(
              catchError((error) => {
                this.listError = apiErrorMessage(error);
                return of(null);
              }),
            );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe((list) => {
        this.listLoading = false;
        if (list) {
          this.list = list;
        }
      });

    this.search.valueChanges
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.reload());

    this.statusFilter.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.reload());

    this.form.controls.unit.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe(() => this.applySuggestion());

    this.materialSearch.valueChanges
      .pipe(
        debounceTime(300),
        map((term) => term.trim()),
        distinctUntilChanged(),
        switchMap((term) => this.searchMaterials(term)),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe((suggestions) => {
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
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (budget) => {
          const first = this.budget === null;
          this.budgetLoading = false;
          this.budget = budget;
          this.loadAdopted();
          if (first) {
            this.compareUf.setValue(budget.uf);
            this.compareDataBase.setValue(budget.dataBase);
            this.reload();
          }
        },
        error: (error) => {
          this.budgetLoading = false;
          this.budgetError = apiErrorMessage(error);
        },
      });
  }

  /** Sem orçamento: UFs e datas-base dos preços de materiais carregados. */
  private loadCompareOptions(): void {
    this.materialService
      .loadFilterOptions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (options) => {
          this.ufs = options.ufs;
          this.dataBases = options.referenceDates;
          this.compareUf.setValue(options.ufs[0] ?? '');
          this.compareDataBase.setValue(options.referenceDates[0] ?? '');
          this.reload();
        },
        error: () => this.reload(),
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
        map((page) => uniqueMaterials(page.items).slice(0, 10)),
        catchError(() => of([])),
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
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (locations) => (this.locations = locations),
          error: (error) => (this.optionsError = apiErrorMessage(error)),
        });
      this.quotationService
        .indexOptions()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (options) => {
            this.indexOptions = options;
            if (this.form.controls.indexId.value === null) {
              this.form.controls.indexId.setValue(
                options.find((item) => item.isDefault)?.id ?? null,
              );
            }
          },
          error: (error) => (this.optionsError = apiErrorMessage(error)),
        });
    }
  }

  closeForm(): void {
    this.formOpen = false;
    this.newLocationOpen = false;
    this.resetForm();
  }

  private resetForm(): void {
    const indexId =
      this.indexOptions.find((item) => item.isDefault)?.id ?? null;
    this.form.reset({
      locationId: null,
      quotedAt: today(),
      validUntil: '',
      unitPrice: '',
      unit: '',
      conversionFactor: '',
      indexId,
      sourceDocument: '',
      notes: '',
    });
    this.material = null;
    this.materialSearch.setValue('', { emitEvent: false });
    this.materialSuggestions = [];
    this.massSuggestion = null;
    this.autoFactor = '';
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
      this.activeSuggestion =
        (this.activeSuggestion + 1) % this.materialSuggestions.length;
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.activeSuggestion =
        (this.activeSuggestion - 1 + this.materialSuggestions.length) %
        this.materialSuggestions.length;
    } else if (event.key === 'Enter' && this.activeSuggestion >= 0) {
      event.preventDefault();
      this.selectMaterial(this.materialSuggestions[this.activeSuggestion]);
    }
  }

  selectMaterial(material: MaterialChoice): void {
    this.material = material;
    this.materialSearch.setValue(`${material.code} — ${material.description}`, {
      emitEvent: false,
    });
    this.showSuggestions = false;
    if (!this.form.controls.unit.value) {
      this.form.controls.unit.setValue(material.unit);
    }
    this.loadMassSuggestion(material.code);
  }

  clearMaterial(): void {
    this.material = null;
    this.materialSearch.setValue('');
    this.massSuggestion = null;
    this.applySuggestion();
  }

  /** Massa por unidade no analítico SICRO da data-base da comparação (ou o mais próximo). */
  private loadMassSuggestion(code: string): void {
    this.massSuggestion = null;
    this.quotationService
      .unitMass(code, this.compareDataBase.value)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .pipe(refreshView(this.cdr))
      .subscribe((mass) => {
        if (this.material?.code === code) {
          this.massSuggestion = mass;
          this.applySuggestion();
        }
      });
  }

  get suggestedFactor(): number | null {
    return suggestedConversion(
      this.form.controls.unit.value,
      this.massSuggestion,
    );
  }

  /** O campo mostra a sugestão (e não um valor digitado). */
  get factorIsSuggested(): boolean {
    const value = this.form.controls.conversionFactor.value.trim();
    return !!value && value === this.autoFactor;
  }

  /**
   * Preenche a conversão com a sugestão do SICRO, sem sobrescrever o que o
   * usuário digitou; limpa a sugestão anterior quando ela deixa de valer.
   */
  private applySuggestion(): void {
    const control = this.form.controls.conversionFactor;
    const current = control.value.trim();
    if (current && current !== this.autoFactor) {
      return;
    }
    const factor = this.suggestedFactor;
    const text = factor === null ? '' : factorText(factor);
    control.setValue(text);
    this.autoFactor = text;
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
          : null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: () => {
          this.saving = false;
          this.closeForm();
          this.reload();
        },
        error: (error) => {
          this.saving = false;
          this.formError = apiErrorMessage(error);
        },
      });
  }

  // ==========================================================
  // AÇÕES
  // ==========================================================

  isInBudget(row: QuotationRow): boolean {
    return !!this.budget?.rows.some((link) => link.quotationId === row.id);
  }

  canAddToBudget(row: QuotationRow): boolean {
    return (
      !!this.budget &&
      !this.budget.finalized &&
      row.status === 'VALID' &&
      !this.isInBudget(row) &&
      this.auth.allows('budget-engine/vincular-cotacao-orcamento')
    );
  }

  // Botões de gravação conforme o grupo (o Revisor só lê; o gateway confere de novo).

  /** Cadastrar local (e fornecedor) sem sair da cotação: Cotador e Orçamentista. */
  get canCreateLocation(): boolean {
    return this.auth.allows('budget-engine/criar-local');
  }

  openNewLocation(): void {
    this.newLocationOpen = true;
    // O painel fica logo abaixo do formulário da cotação (não pode ficar dentro: tem o próprio form).
    setTimeout(() => document.getElementById('quotation-new-location')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  /** O local recém-cadastrado entra na lista e fica escolhido; o resto do formulário fica como está. */
  onLocationCreated(location: SupplierLocation): void {
    this.newLocationOpen = false;
    this.quotationService
      .locationOptions()
      .pipe(refreshView(this.cdr), takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (locations) => {
          this.locations = locations;
          this.form.controls.locationId.setValue(location.id);
          this.form.controls.locationId.markAsTouched();
        },
        error: (error) => (this.optionsError = apiErrorMessage(error)),
      });
  }

  get canCreate(): boolean {
    return this.auth.allows('budget-engine/criar-cotacao');
  }

  get canUpdate(): boolean {
    return this.auth.allows('budget-engine/atualizar-cotacao');
  }

  get canDelete(): boolean {
    return this.auth.allows('budget-engine/excluir-cotacao');
  }

  /** Frete e remoção das cotações do orçamento. */
  get canEditBudgetLinks(): boolean {
    return this.auth.allows('budget-engine/atualizar-frete-cotacao-orcamento');
  }

  /** Adotar a cotação como valor do material no orçamento (13, passo 1). */
  get canAdopt(): boolean {
    return this.auth.allows('budget-engine/adotar-cotacao-valor-insumo');
  }

  /** Valores de insumo do orçamento que vieram de cotação. */
  loadAdopted(): void {
    if (!this.budgetId || !this.budget?.rows.length || !this.auth.allows('budget-engine/listar-valores-insumo')) {
      this.adopted = new Map();
      return;
    }
    this.budgetApi
      .listInputValues(this.budgetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (response) => {
          this.adopted = new Map(
            response.results
              .filter((item) => item.budget_quotation_id !== null)
              .map((item) => [item.budget_quotation_id as number, item.value]),
          );
        },
        error: () => undefined,
      });
  }

  adopt(link: BudgetQuotationRow): void {
    const budgetId = this.budgetId;
    if (!budgetId) {
      return;
    }
    const price = link.adjustment?.adjustedPrice || link.price;
    this.dialog.confirmThen(
      `Usar ${price} /${link.sicro?.unit} de ${link.supplier} para ${link.materialCode} ` +
        'em todas as composições do orçamento, no lugar do SICRO?',
      () => {
        this.actionError = '';
        this.adoptNotice = '';
        this.budgetApi
          .adoptQuotation(budgetId, link.id)
          .pipe(takeUntilDestroyed(this.destroyRef))
          .pipe(refreshView(this.cdr))
          .subscribe({
            next: (value) => {
              this.adoptNotice =
                `${value.code} passa a valer ${formatUnitPrice(value.value)} /${value.unit} no orçamento.`;
              this.loadAdopted();
            },
            error: (error) => (this.actionError = apiErrorMessage(error)),
          });
      },
      { confirmLabel: 'Adotar no orçamento', danger: false, view: this.cdr },
    );
  }

  addToBudget(row: QuotationRow): void {
    if (!this.budgetId) {
      return;
    }
    this.runAction(
      this.quotationService.addToBudget(this.budgetId, row.id),
      true,
    );
  }

  // ==========================================================
  // FRETE ATÉ A OBRA (UC 8b)
  // ==========================================================

  readonly vias = VIAS;

  readonly viaNames: Record<TransportVia, string> = {
    LN: 'Leito natural',
    RP: 'Revestimento primário',
    PV: 'Pavimentada',
    FO: 'Ferrovia',
  };

  /** Cotação do orçamento com o editor de frete aberto. */
  freightLinkId: number | null = null;

  readonly freightForm = new FormGroup({
    destination: new FormControl('', { nonNullable: true }),
    LN: new FormControl('', {
      nonNullable: true,
      validators: Validators.pattern(KM_PATTERN),
    }),
    RP: new FormControl('', {
      nonNullable: true,
      validators: Validators.pattern(KM_PATTERN),
    }),
    PV: new FormControl('', {
      nonNullable: true,
      validators: Validators.pattern(KM_PATTERN),
    }),
    FO: new FormControl('', {
      nonNullable: true,
      validators: Validators.pattern(KM_PATTERN),
    }),
  });

  openFreight(link: BudgetQuotationRow): void {
    this.freightLinkId = link.id;
    this.fillFreight(link.freight.destination, link.freight.km);
  }

  /** Copia para o editor a rota do material nos transportes do orçamento. */
  useBudgetRoute(link: BudgetQuotationRow): void {
    const suggestion = link.freight.suggestion;
    if (suggestion) {
      this.fillFreight(suggestion.destination, suggestion.km);
    }
  }

  cancelFreight(): void {
    this.freightLinkId = null;
  }

  saveFreight(): void {
    if (
      !this.budgetId ||
      this.freightLinkId === null ||
      this.freightForm.invalid
    ) {
      this.freightForm.markAllAsTouched();
      return;
    }
    const value = this.freightForm.getRawValue();
    const km = Object.fromEntries(
      VIAS.map((via) => [via, normalizePrice(value[via]) || '0']),
    ) as ViaKm;
    const linkId = this.freightLinkId;
    this.freightLinkId = null;
    this.runAction(
      this.quotationService.updateFreight(
        this.budgetId,
        linkId,
        value.destination.trim(),
        km,
      ),
      true,
    );
  }

  private fillFreight(destination: string, km: ViaKm): void {
    const text = (value: string) =>
      Number(value) > 0 ? String(Number(value)).replace('.', ',') : '';
    this.freightForm.setValue({
      destination,
      LN: text(km.LN),
      RP: text(km.RP),
      PV: text(km.PV),
      FO: text(km.FO),
    });
  }

  removeFromBudget(linkId: number): void {
    if (!this.budgetId) {
      return;
    }
    this.runAction(
      this.quotationService.removeFromBudget(this.budgetId, linkId),
      true,
    );
  }

  invalidate(row: QuotationRow): void {
    this.dialog.confirmThen(
      `Cancelar a cotação de ${row.materialCode} de ${row.supplier}?`,
      () => {
        this.runAction(this.quotationService.setStatus(row.id, 'CANCELLED'), false);
      }, { confirmLabel: 'Cancelar a cotação', danger: true, view: this.cdr },
    );
  }

  remove(row: QuotationRow): void {
    this.dialog.confirmThen(
      `Excluir a cotação de ${row.materialCode} de ${row.supplier}?`,
      () => {
        this.runAction(this.quotationService.delete(row.id), false);
      },
      { view: this.cdr },
    );
  }

  private runAction(action: Observable<unknown>, budgetChanged: boolean): void {
    this.actionError = '';
    action.pipe(takeUntilDestroyed(this.destroyRef)).pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        if (budgetChanged) {
          this.loadBudget();
        }
        this.reload();
      },
      error: (error) => (this.actionError = apiErrorMessage(error)),
    });
  }

  // ==========================================================
  // EXIBIÇÃO
  // ==========================================================

  /** Unidade cotada ≠ unidade do SICRO: pede a conversão. */
  get needsConversion(): boolean {
    const unit = normalizeUnit(this.form.controls.unit.value);
    const base = normalizeUnit(this.material?.unit ?? '');
    return (
      !!this.material &&
      !!unit &&
      unit !== base &&
      !this.form.controls.conversionFactor.value.trim()
    );
  }

  get rows(): QuotationRow[] {
    return this.list?.rows ?? [];
  }

  get compareLabel(): string {
    return this.list?.reference || '';
  }

  /** "jan/2017" para os selects de data-base. */
  monthLabel(value: string): string {
    return formatMonthYear(value);
  }

  directionLabel(direction: string | null): string {
    return direction === 'above'
      ? 'acima do SICRO'
      : direction === 'below'
        ? 'abaixo do SICRO'
        : 'igual ao SICRO';
  }
}

function uniqueMaterials(items: Material[]): MaterialChoice[] {
  const seen = new Map<string, MaterialChoice>();
  for (const item of items) {
    if (!seen.has(item.code)) {
      seen.set(item.code, {
        code: item.code,
        description: item.description,
        unit: item.unit,
      });
    }
  }
  return [...seen.values()];
}
