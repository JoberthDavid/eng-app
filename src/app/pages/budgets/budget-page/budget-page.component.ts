import {
  Component,
  DestroyRef,
  inject
} from '@angular/core';

import {
  takeUntilDestroyed
} from '@angular/core/rxjs-interop';

import {
  DatePipe
} from '@angular/common';

import {
  Observable,
  catchError,
  debounceTime,
  map,
  of,
  switchMap,
  tap
} from 'rxjs';

import {
  HttpErrorResponse
} from '@angular/common/http';

import {
  ActivatedRoute,
  Router,
  RouterLink
} from '@angular/router';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import {
  BUDGET_STATUS_LABELS,
  Budget,
  BudgetBdi,
  BudgetStatus,
  ServiceItem,
  CompositionCatalogItem,
  CompositionItem
} from '../../../models/budget.model';

import {
  Project
} from '../../../models/project.model';

import {
  ProjectService
} from '../../../services/project.service';
import {
  NOT_CALCULATED
} from '../../../core/integrations/budget/budget-api.mapper';
import {
  ApiBudgetInput
} from '../../../core/integrations/budget/budget-api.models';

import {
  CompositionCalculationRequest
} from '../../../core/integrations/composition/composition.models';

import {
  CompositionService
} from '../../../core/integrations/composition/composition.service';

import {
  apiErrorMessage
} from '../../../core/api/api-error';

import {
  Bdi
} from '../../../models/bdi.model';

import {
  BdiService
} from '../../../services/bdi.service';

import {
  SicroCompositionCatalogService,
  sicroDescription
} from '../../../services/sicro-composition-catalog.service';


/** Sugestão da busca de composições (pricebook-engine). */
export interface CompositionSuggestion {
  code: string;
  description: string;
  /**
   * Data-base (AAAA-MM-DD) mais recente em que a composição
   * existe no catálogo; null quando desconhecida.
   */
  latestReferenceDate?: string | null;
}


/** Maior data ISO (AAAA-MM-DD) da lista, ou null se vazia. */
export function latestIsoDate(
  dates: readonly string[] | null | undefined
): string | null {

  const valid = (dates ?? []).filter(date =>
    /^\d{4}-\d{2}-\d{2}$/.test(date)
  );

  // Em ISO, a ordem alfabética é a ordem cronológica.
  return valid.length > 0 ? [...valid].sort()[valid.length - 1] : null;

}

/** Busca só a partir deste número de caracteres. */
const MIN_COMPOSITION_SEARCH_LENGTH = 2;


@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    ReactiveFormsModule
  ],
  templateUrl: './budget-page.component.html',
  styleUrl: './budget-page.component.scss'
})
export class BudgetPageComponent {

  private readonly route =
    inject(ActivatedRoute);

  private readonly router =
    inject(Router);

  private readonly projectService =
    inject(ProjectService);

  private readonly compositionService =
    inject(CompositionService);

  private readonly bdiService =
    inject(BdiService);

  private readonly sicroCatalog =
    inject(SicroCompositionCatalogService);

  private readonly destroyRef =
    inject(DestroyRef);


  budget: Budget | null = null;

  project: Project | null = null;

  showCreateServiceForm = false;

  showAddCompositionForm = false;

  selectedService: ServiceItem | null = null;

  expandedServiceCode: string | null = null;

  compositions: CompositionCatalogItem[] = [];

  isCalculatingComposition = false;

  compositionCalculationError: string | null = null;


  isLoading = true;

  loadError: string | null = null;

  isSavingService = false;

  serviceSaveError: string | null = null;

  /** BDIs cadastrados (tela de BDI), para vincular ao orçamento. */
  bdiCatalog: Bdi[] = [];

  isSavingBdi = false;

  bdiError: string | null = null;

  /** Aviso exibido ao voltar da tela de BDI com um BDI recém-criado. */
  bdiNotice: string | null = null;

  /**
   * Data-base de referência que a composição escolhida já usa neste
   * orçamento. Enquanto definida, o campo fica travado nela: a mesma
   * composição tem uma só estrutura (e um só custo) no orçamento.
   */
  lockedReferenceDate: string | null = null;

  /** Cálculo dos custos pelo budget-engine (calcular-orcamento). */
  isCalculatingCosts = false;

  costErrors: string[] = [];

  /** Avisos do cálculo que não o impedem (ex.: composição sem BDI). */
  costWarnings: string[] = [];

  readonly bdiToLink = new FormControl<number | null>(null);

  readonly statusLabels = BUDGET_STATUS_LABELS;

  /* Edição do orçamento (dados e status). */
  showEditBudgetForm = false;

  isSavingBudget = false;

  budgetError: string | null = null;

  readonly budgetEditForm = new FormGroup({
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)]
    }),
    sourceFileUf: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^[A-Za-z]{2}$/)
      ]
    }),
    monetaryBaseDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    methodology: new FormControl<'SC' | 'SN'>('SC', { nonNullable: true }),
    typeSystem: new FormControl<'ON' | 'DS' | 'NA'>('ON', { nonNullable: true })
  });

  /** Serviço em edição no formulário de serviço; null = novo serviço. */
  editingService: ServiceItem | null = null;

  /* Edição de uma composição (fator e BDI), na própria linha. */
  editingComposition: CompositionItem | null = null;

  readonly compositionEditForm = new FormGroup({
    factor: new FormControl(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.000001)]
    }),
    budgetBdiId: new FormControl('', { nonNullable: true })
  });

  /* NER vinculado (UC4). */
  isSavingNer = false;

  nerError: string | null = null;

  /** Gravação de serviço ou composição (editar, excluir). */
  isSavingContent = false;

  contentError: string | null = null;

  /*
   * Busca de composição em tempo real (código ou descrição),
   * pelo catálogo SICRO do pricebook-engine.
   */
  readonly compositionSearch = new FormControl('', { nonNullable: true });

  compositionSuggestions: CompositionSuggestion[] = [];

  selectedComposition: CompositionSuggestion | null = null;

  isSearchingCompositions = false;

  compositionSearchError: string | null = null;

  showCompositionSuggestions = false;

  activeSuggestionIndex = -1;


  constructor() {

    this.compositions =
      this.buildCompositionOptions();

    this.watchCompositionSearch();

    const budgetId =
      this.route.snapshot.paramMap.get('id');

    if (!budgetId) {

      this.isLoading = false;

      return;

    }

    this.projectService.loadBudget(budgetId).subscribe({

      next: budget => {

        this.budget = budget;

        this.project =
          this.projectService.getById(budget.projectId);

        this.compositions =
          this.buildCompositionOptions();

        this.isLoading = false;

        this.loadCompositionDescriptions();

        this.loadBdiCatalog();

        this.linkBdiCreatedOnBdiPage();

        this.calculateCosts();

        this.scrollToFragment();

      },

      error: (error: unknown) => {

        this.loadError = apiErrorMessage(error);

        this.isLoading = false;

      }

    });

  }


  serviceForm = new FormGroup({

    code: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    description: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    unit: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    quantity: new FormControl(0, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(0)
      ]
    })

  });


  compositionForm = new FormGroup({

    code: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    referenceDate: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    factor: new FormControl(1, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(0.000001)
      ]
    }),

    /* Vínculo de BDI do orçamento; vazio = BDI ainda não definido. */
    budgetBdiId: new FormControl('', {
      nonNullable: true
    })

  });


  get isFinalized(): boolean {

    return this.budget?.status === 'FINALIZED';

  }


  /** BDIs cadastrados que ainda não estão no orçamento. */
  get unlinkedBdis(): Bdi[] {

    const linked = new Set(
      this.budget?.bdis.map(link => link.bdiId) ?? []
    );

    return this.bdiCatalog.filter(bdi => !linked.has(bdi.id));

  }


  /** Percentual em pt-BR (ex.: 22,45 %); '—' sem valor. */
  formatPercent(value: string | null | undefined): string {

    const amount = Number(value);

    if (value === null || value === undefined || !Number.isFinite(amount)) {
      return '—';
    }

    return `${amount.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} %`;

  }


  bdiName(budgetBdiId: string | null | undefined): string {

    if (!budgetBdiId) {
      return '—';
    }

    return (
      this.budget?.bdis.find(link => link.id === budgetBdiId)?.name ??
      '—'
    );

  }


  private loadBdiCatalog(): void {

    this.bdiService.getBdis().subscribe({

      next: bdis => {

        this.bdiCatalog = bdis;

      },

      error: (error: unknown) => {

        this.bdiError =
          'Não foi possível carregar os BDIs cadastrados: ' +
          apiErrorMessage(error);

      }

    });

  }


  /**
   * Volta da tela de BDI (`?bdi=<id>`) após criar um BDI a partir
   * deste orçamento: vincula-o automaticamente e limpa a URL.
   */
  private linkBdiCreatedOnBdiPage(): void {

    const budget = this.budget;

    const createdBdiId =
      Number(this.route.snapshot.queryParamMap.get('bdi'));

    if (!budget || !createdBdiId) {
      return;
    }

    // Remove o ?bdi= da URL para não revincular ao recarregar a página.
    this.router.navigate(['/orcamentos', budget.id], { replaceUrl: true });

    if (
      this.isFinalized ||
      budget.bdis.some(link => link.bdiId === createdBdiId)
    ) {
      return;
    }

    this.isSavingBdi = true;

    this.bdiError = null;

    this.projectService.linkBdiToBudget(budget.id, createdBdiId).subscribe({

      next: link => {

        this.bdiNotice =
          `BDI "${link.name}" criado e vinculado ao orçamento.`;

        this.isSavingBdi = false;

      },

      error: (error: unknown) => {

        this.bdiError =
          'BDI criado, mas não foi possível vinculá-lo ao orçamento: ' +
          apiErrorMessage(error);

        this.isSavingBdi = false;

      }

    });

  }


  linkBdi(): void {

    const budget = this.budget;

    const bdiId = this.bdiToLink.value;

    if (!budget || bdiId === null || this.isSavingBdi) {
      return;
    }

    this.isSavingBdi = true;

    this.bdiError = null;

    this.projectService.linkBdiToBudget(budget.id, Number(bdiId)).subscribe({

      next: () => {

        this.bdiToLink.setValue(null);

        this.isSavingBdi = false;

      },

      error: (error: unknown) => {

        this.bdiError = apiErrorMessage(error);

        this.isSavingBdi = false;

      }

    });

  }


  unlinkBdi(link: BudgetBdi): void {

    const budget = this.budget;

    if (!budget || this.isSavingBdi) {
      return;
    }

    this.isSavingBdi = true;

    this.bdiError = null;

    this.projectService.unlinkBdiFromBudget(budget.id, link.id).subscribe({

      next: () => {

        this.isSavingBdi = false;

      },

      error: (error: unknown) => {

        this.bdiError = apiErrorMessage(error);

        this.isSavingBdi = false;

      }

    });

  }


  /**
   * Monta as opções disponíveis no formulário.
   *
   * Além do catálogo demonstrativo, inclui as composições
   * que já estão vinculadas aos serviços deste orçamento.
   *
   * Isso permite selecionar uma composição existente mesmo
   * quando ela ainda não está no catálogo demonstrativo.
   */
  private buildCompositionOptions(): CompositionCatalogItem[] {

    const options =
      new Map<string, CompositionCatalogItem>();

    for (
      const composition of
      this.projectService.getCompositions()
    ) {

      options.set(
        composition.code,
        composition
      );

    }

    for (const service of this.budget?.services ?? []) {

      for (const composition of service.compositions) {

        options.set(
          composition.code,
          composition
        );

      }

    }

    return Array.from(options.values());

  }


  openCreateService(): void {

    this.serviceForm.reset({
      code: '',
      description: '',
      unit: '',
      quantity: 0
    });

    this.serviceSaveError = null;

    this.editingService = null;

    this.showCreateServiceForm = true;

  }


  cancelCreateService(): void {

    this.showCreateServiceForm = false;

    this.editingService = null;

  }


  createService(): void {

    if (
      !this.budget ||
      this.serviceForm.invalid ||
      this.isSavingService
    ) {

      this.serviceForm.markAllAsTouched();

      return;

    }

    this.isSavingService = true;

    this.serviceSaveError = null;

    const editing = this.editingService;

    const previousCode = editing?.code;

    const request = editing
      ? this.projectService.updateService(
        this.budget.id,
        editing,
        this.serviceForm.getRawValue()
      )
      : this.projectService.addServiceToBudget(
        this.budget.id,
        this.serviceForm.getRawValue()
      );

    request.subscribe({

      next: service => {

        this.showCreateServiceForm = false;

        this.isSavingService = false;

        this.editingService = null;

        if (editing) {

          if (this.expandedServiceCode === previousCode) {
            this.expandedServiceCode = service.code;
          }

          // A quantidade do serviço entra no custo total.
          this.calculateCosts();

        }

      },

      error: (error: unknown) => {

        this.serviceSaveError = apiErrorMessage(error);

        this.isSavingService = false;

      }

    });

  }


  openEditService(service: ServiceItem): void {

    this.serviceForm.reset({
      code: service.code,
      description: service.description,
      unit: service.unit,
      quantity: service.quantity
    });

    this.serviceSaveError = null;

    this.editingService = service;

    this.showCreateServiceForm = true;

  }


  deleteService(service: ServiceItem): void {

    if (!this.budget || this.isSavingContent) {
      return;
    }

    const compositions = service.compositions.length;

    const message =
      `Excluir o serviço ${service.code}` +
      (compositions > 0
        ? ` e as suas ${compositions} composição(ões)?`
        : '?');

    if (!this.confirmAction(message)) {
      return;
    }

    this.runContentChange(
      this.projectService.deleteService(this.budget.id, service),
      () => {
        if (this.expandedServiceCode === service.code) {
          this.expandedServiceCode = null;
        }
      }
    );

  }


  openEditComposition(composition: CompositionItem): void {

    this.compositionEditForm.reset({
      factor: composition.factor,
      budgetBdiId: composition.budgetBdiId ?? ''
    });

    this.contentError = null;

    this.editingComposition = composition;

  }


  cancelEditComposition(): void {

    this.editingComposition = null;

  }


  saveComposition(service: ServiceItem): void {

    const composition = this.editingComposition;

    if (
      !this.budget ||
      !composition ||
      this.compositionEditForm.invalid ||
      this.isSavingContent
    ) {

      this.compositionEditForm.markAllAsTouched();

      return;

    }

    const form = this.compositionEditForm.getRawValue();

    this.runContentChange(
      this.projectService.updateComposition(
        this.budget.id,
        service,
        composition,
        {
          factor: Number(form.factor),
          budgetBdiId: form.budgetBdiId || null
        }
      ),
      () => {
        this.editingComposition = null;
      }
    );

  }


  removeComposition(
    service: ServiceItem,
    composition: CompositionItem
  ): void {

    if (!this.budget || this.isSavingContent) {
      return;
    }

    if (
      !this.confirmAction(
        `Remover a composição ${composition.code} do serviço ${service.code}?`
      )
    ) {
      return;
    }

    this.runContentChange(
      this.projectService.removeComposition(
        this.budget.id,
        service,
        composition
      )
    );

  }


  /**
   * Grava uma alteração de serviço ou composição e recalcula os
   * custos: o budget-engine não guarda custos.
   */
  private runContentChange(
    request: Observable<unknown>,
    onSuccess: () => void = () => undefined
  ): void {

    this.isSavingContent = true;

    this.contentError = null;

    request.subscribe({

      next: () => {

        this.isSavingContent = false;

        onSuccess();

        this.calculateCosts();

      },

      error: (error: unknown) => {

        this.contentError = apiErrorMessage(error);

        this.isSavingContent = false;

      }

    });

  }


  /** Desvincula o NER (o cálculo continua salvo no budget-engine). */
  unlinkNer(): void {

    const budget = this.budget;

    if (
      !budget ||
      this.isSavingNer ||
      !this.confirmAction('Desvincular o NER deste orçamento?')
    ) {
      return;
    }

    this.isSavingNer = true;

    this.nerError = null;

    this.projectService.unlinkNerFromBudget(budget.id).subscribe({

      next: () => {

        this.isSavingNer = false;

      },

      error: (error: unknown) => {

        this.nerError = apiErrorMessage(error);

        this.isSavingNer = false;

      }

    });

  }


  // ==========================================================
  // ORÇAMENTO: DADOS, STATUS E EXCLUSÃO
  // ==========================================================

  /** Transições aceitas pelo budget-engine a partir do status atual. */
  get nextStatuses(): BudgetStatus[] {

    switch (this.budget?.status) {
      case 'DRAFT':
        return ['ACTIVE'];
      case 'ACTIVE':
        return ['DRAFT', 'FINALIZED'];
      default:
        return [];
    }

  }


  statusActionLabel(status: BudgetStatus): string {

    switch (status) {
      case 'ACTIVE':
        return 'Ativar orçamento';
      case 'DRAFT':
        return 'Voltar para rascunho';
      default:
        return 'Finalizar orçamento';
    }

  }


  changeStatus(status: BudgetStatus): void {

    const budget = this.budget;

    if (!budget || this.isSavingBudget) {
      return;
    }

    if (
      status === 'FINALIZED' &&
      !this.confirmAction(
        'Finalizar o orçamento? Depois de finalizado, ele não pode mais ' +
        'ser alterado nem voltar a rascunho.'
      )
    ) {
      return;
    }

    this.saveBudget({ status });

  }


  openEditBudget(): void {

    const budget = this.budget;

    if (!budget) {
      return;
    }

    this.budgetEditForm.reset({
      description: budget.description,
      sourceFileUf: budget.sourceFileUf,
      monetaryBaseDate: budget.monetaryBaseDate,
      methodology: budget.methodology,
      typeSystem: budget.typeSystem
    });

    // Com o orçamento ativo, a base de preços fica travada.
    const priceBase = [
      'sourceFileUf',
      'monetaryBaseDate',
      'methodology',
      'typeSystem'
    ] as const;

    priceBase.forEach(name => {
      const control = this.budgetEditForm.controls[name];

      if (budget.status === 'DRAFT') {
        control.enable();
      } else {
        control.disable();
      }
    });

    this.budgetError = null;

    this.showEditBudgetForm = true;

  }


  cancelEditBudget(): void {

    this.showEditBudgetForm = false;

  }


  updateBudget(): void {

    const budget = this.budget;

    if (!budget || this.budgetEditForm.invalid || this.isSavingBudget) {

      this.budgetEditForm.markAllAsTouched();

      return;

    }

    const form = this.budgetEditForm.getRawValue();

    const changes: ApiBudgetInput = {
      description: form.description.trim()
    };

    if (budget.status === 'DRAFT') {
      changes.source_file_uf = form.sourceFileUf.trim().toUpperCase();
      changes.monetary_base_date = form.monetaryBaseDate;
      changes.methodology = form.methodology;
      changes.type_system = form.typeSystem;
    }

    this.saveBudget(changes, () => {
      this.showEditBudgetForm = false;
    });

  }


  private saveBudget(
    changes: ApiBudgetInput,
    onSuccess: () => void = () => undefined
  ): void {

    const budget = this.budget;

    if (!budget) {
      return;
    }

    const priceBase = this.priceBaseKey(budget);

    this.isSavingBudget = true;

    this.budgetError = null;

    this.projectService.updateBudget(budget.id, changes).subscribe({

      next: () => {

        this.isSavingBudget = false;

        onSuccess();

        // Outra UF, data-base, metodologia ou sistema: outros preços.
        if (this.priceBaseKey(budget) !== priceBase) {
          this.calculateCosts();
        }

      },

      error: (error: unknown) => {

        this.budgetError = apiErrorMessage(error);

        this.isSavingBudget = false;

      }

    });

  }


  private priceBaseKey(budget: Budget): string {

    return [
      budget.sourceFileUf,
      budget.monetaryBaseDate,
      budget.methodology,
      budget.typeSystem
    ].join('|');

  }


  deleteBudget(): void {

    const budget = this.budget;

    if (!budget || this.isSavingBudget) {
      return;
    }

    if (
      !this.confirmAction(
        'Excluir este orçamento, com todos os serviços e composições?'
      )
    ) {
      return;
    }

    this.isSavingBudget = true;

    this.budgetError = null;

    this.projectService.deleteBudget(budget.id).subscribe({

      next: () => {

        this.isSavingBudget = false;

        this.router.navigate(['/projetos', budget.projectId]);

      },

      error: (error: unknown) => {

        this.budgetError = apiErrorMessage(error);

        this.isSavingBudget = false;

      }

    });

  }


  /** Confirmação do usuário antes de ações destrutivas. */
  private confirmAction(message: string): boolean {

    return window.confirm(message);

  }


  /**
   * A cada digitação (com pausa de 300 ms), consulta o
   * pricebook-engine. Uma nova digitação cancela a anterior.
   */
  private watchCompositionSearch(): void {

    this.compositionSearch.valueChanges.pipe(

      map(value => value.trim()),

      tap(term => {
        // Texto mudou: a composição escolhida deixa de valer.
        if (
          this.selectedComposition &&
          term !== this.compositionLabel(this.selectedComposition)
        ) {
          this.clearSelectedComposition();
        }
      }),

      debounceTime(300),

      switchMap(term => this.findCompositions(term)),

      takeUntilDestroyed(this.destroyRef)

    ).subscribe(suggestions => {

      this.compositionSuggestions = suggestions;

      this.activeSuggestionIndex = suggestions.length > 0 ? 0 : -1;

      this.isSearchingCompositions = false;

    });

  }


  private findCompositions(
    term: string
  ): Observable<CompositionSuggestion[]> {

    this.compositionSearchError = null;

    if (
      term.length < MIN_COMPOSITION_SEARCH_LENGTH ||
      (this.selectedComposition &&
        term === this.compositionLabel(this.selectedComposition))
    ) {
      this.isSearchingCompositions = false;
      return of([]);
    }

    this.isSearchingCompositions = true;

    this.showCompositionSuggestions = true;

    return this.sicroCatalog.searchCompositions(term).pipe(

      map(response =>
        response.results.map(item => ({
          code: item.code,
          description:
            item.descriptions.find(d => d.group === 'CO')?.description ??
            item.descriptions[0]?.description ??
            '',
          latestReferenceDate: latestIsoDate(item.source_files)
        }))
      ),

      catchError((error: unknown) => {

        console.error('Erro ao buscar composições:', error);

        this.compositionSearchError =
          'Não foi possível consultar o catálogo de composições. ' +
          'Mostrando só as composições já conhecidas.';

        return of(this.findLocalCompositions(term));

      })

    );

  }


  /** Alternativa sem rede: composições já conhecidas pela tela. */
  private findLocalCompositions(
    term: string
  ): CompositionSuggestion[] {

    const needle = term.toLowerCase();

    return this.compositions
      .filter(item =>
        item.code.toLowerCase().startsWith(needle) ||
        item.description.toLowerCase().includes(needle)
      )
      .slice(0, 15)
      .map(item => ({
        code: item.code,
        description: item.description
      }));

  }


  compositionLabel(
    composition: CompositionSuggestion
  ): string {

    return `${composition.code} — ${composition.description}`;

  }


  /**
   * Escolhe a composição: preenche o código do formulário e,
   * se ainda vazia, a data-base de referência.
   */
  selectComposition(
    composition: CompositionSuggestion
  ): void {

    this.selectedComposition = composition;

    this.compositionForm.controls.code.setValue(composition.code);

    this.compositionSearch.setValue(
      this.compositionLabel(composition),
      { emitEvent: false }
    );

    this.compositionSuggestions = [];

    this.showCompositionSuggestions = false;

    this.activeSuggestionIndex = -1;

    this.compositionCalculationError = null;

    this.fillReferenceDate(composition);

  }


  private clearSelectedComposition(): void {

    this.selectedComposition = null;

    this.compositionForm.controls.code.setValue('');

    this.unlockReferenceDate();

  }


  /**
   * Teclado na busca: setas navegam, Enter escolhe e Esc fecha.
   */
  onCompositionSearchKeydown(
    event: KeyboardEvent
  ): void {

    const count = this.compositionSuggestions.length;

    switch (event.key) {

      case 'ArrowDown':
        if (count > 0) {
          event.preventDefault();
          this.showCompositionSuggestions = true;
          this.activeSuggestionIndex =
            (this.activeSuggestionIndex + 1) % count;
        }
        break;

      case 'ArrowUp':
        if (count > 0) {
          event.preventDefault();
          this.activeSuggestionIndex =
            (this.activeSuggestionIndex - 1 + count) % count;
        }
        break;

      case 'Enter':
        // Enter na busca escolhe a sugestão, não envia o formulário.
        if (this.showCompositionSuggestions && count > 0) {
          event.preventDefault();
          this.selectComposition(
            this.compositionSuggestions[
              Math.max(this.activeSuggestionIndex, 0)
            ]
          );
        }
        break;

      case 'Escape':
        this.showCompositionSuggestions = false;
        break;

    }

  }


  onCompositionSearchBlur(): void {

    // Espera o clique numa sugestão antes de fechar a lista.
    setTimeout(() => {
      this.showCompositionSuggestions = false;
    }, 150);

  }


  onCompositionSearchFocus(): void {

    if (this.compositionSuggestions.length > 0) {
      this.showCompositionSuggestions = true;
    }

  }


  openAddComposition(
    service: ServiceItem
  ): void {

    this.selectedService = service;

    this.compositionForm.reset({
      code: '',
      referenceDate: '',
      factor: 1,
      // Com um único BDI no orçamento, ele já vem escolhido.
      budgetBdiId:
        this.budget?.bdis.length === 1
          ? this.budget.bdis[0].id
          : ''
    });

    this.compositionCalculationError = null;

    this.unlockReferenceDate();

    this.compositionSearch.setValue('', { emitEvent: false });

    this.compositionSuggestions = [];

    this.selectedComposition = null;

    this.compositionSearchError = null;

    this.showCompositionSuggestions = false;

    this.showAddCompositionForm = true;

  }


  cancelAddComposition(): void {

    if (this.isCalculatingComposition) {
      return;
    }

    this.selectedService = null;

    this.compositionCalculationError = null;

    this.showAddCompositionForm = false;

  }


  /** Data-base de referência da composição já gravada no orçamento. */
  private existingReferenceDate(code: string): string | null {

    for (const service of this.budget?.services ?? []) {

      const composition = service.compositions.find(
        item => item.code === code
      );

      if (composition?.referenceDate) {
        return composition.referenceDate;
      }

    }

    return null;

  }


  private unlockReferenceDate(): void {

    this.lockedReferenceDate = null;

    this.compositionForm.controls.referenceDate.enable();

  }


  /**
   * Preenche a data-base de referência da composição escolhida.
   *
   * Se o catálogo conhece as datas-base em que a composição
   * existe, usa a mais recente (substituindo o valor anterior,
   * que pode ser de outra composição). Senão, só preenche o
   * campo vazio: com a data conhecida pela tela ou com a
   * data-base do orçamento. O usuário pode alterar depois.
   *
   * Exceção: se a composição já está no orçamento, usa a data-base
   * dela e trava o campo, porque o budget-engine recusa a mesma
   * composição com outra data-base de referência.
   *
   * O input HTML do tipo date utiliza o formato ISO.
   */
  private fillReferenceDate(
    composition: CompositionSuggestion
  ): void {

    const control =
      this.compositionForm.controls.referenceDate;

    const existing =
      this.existingReferenceDate(composition.code);

    if (existing) {
      control.setValue(existing);
      control.disable();
      this.lockedReferenceDate = existing;
      return;
    }

    this.unlockReferenceDate();

    if (composition.latestReferenceDate) {
      control.setValue(composition.latestReferenceDate);
      return;
    }

    if (control.value) {
      return;
    }

    const known =
      this.compositions.find(item => item.code === composition.code)
        ?.referenceDate;

    const date =
      known || this.budget?.monetaryBaseDate || '';

    if (!date) {
      return;
    }

    try {

      control.setValue(this.normalizeDateForApi(date));

    } catch {

      control.setValue('');

    }

  }



  /**
   * Solicita o cálculo da composição ao Composition Engine
   * exclusivamente por meio do Manifold API.
   *
   * O custo unitário é retornado pelo backend.
   * O Angular não executa o cálculo do custo da composição.
   */
  addComposition(): void {

    const budget = this.budget;

    const selectedService = this.selectedService;


    if (
      !budget ||
      !selectedService ||
      this.compositionForm.invalid ||
      this.isCalculatingComposition
    ) {

      this.compositionForm.markAllAsTouched();

      return;

    }


    const compositionCode =
      this.compositionForm.controls.code.value;

    const catalogComposition =
      this.selectedComposition?.code === compositionCode
        ? this.selectedComposition
        : this.compositions.find(
            item => item.code === compositionCode
          );


    if (!catalogComposition) {

      this.compositionCalculationError =
        'A composição selecionada não foi encontrada.';

      return;

    }


    const factor =
      this.compositionForm.controls.factor.value;


    let request: CompositionCalculationRequest;


    /*
     * Converte as datas para o formato esperado pelo backend.
     *
     * Atualmente, os dados demonstrativos do frontend usam
     * DD/MM/AAAA, enquanto o Composition Engine recebe AAAA-MM-DD.
     */
    try {

      request = {

        composition_code:
          catalogComposition.code,

        source_file_uf:
          budget.sourceFileUf,

        type_system:
          budget.typeSystem,

        methodology:
          budget.methodology,

        monetary_base_date:
          this.normalizeDateForApi(
            budget.monetaryBaseDate
          ),

        reference_base_date:
          this.normalizeDateForApi(
            this.compositionForm.controls.referenceDate.value
          )

      };

    } catch (error: unknown) {

      this.compositionCalculationError =
        this.getCalculationErrorMessage(error);

      return;

    }


    this.compositionCalculationError = null;

    this.isCalculatingComposition = true;


    this.compositionService
      .calculate(request)
      .subscribe({

        next: response => {

          /*
           * O custo unitário vem do backend; o orçamento guarda
           * só código, data de referência e fator. A quantidade
           * (serviço × fator) é montada no mapeamento.
           */
          this.projectService.addCompositionToService(
            budget.id,
            selectedService,
            {
              code: response.composition_id,
              referenceDate: response.reference_base_date,
              factor,
              budgetBdiId:
                this.compositionForm.controls.budgetBdiId.value || null
            },
            {
              description: catalogComposition.description,
              unitCost: String(response.unit_cost)
            }
          ).subscribe({

            next: () => {

              this.showAddCompositionForm = false;

              this.selectedService = null;

              this.isCalculatingComposition = false;

              // Atualiza custo total da composição e total do orçamento.
              this.calculateCosts();

            },

            error: (error: unknown) => {

              this.compositionCalculationError =
                apiErrorMessage(error);

              this.isCalculatingComposition = false;

            }

          });

        },

        error: (error: unknown) => {

          this.compositionCalculationError =
            this.getCalculationErrorMessage(error);

          this.isCalculatingComposition = false;

        }

      });

  }


  /**
   * Formata um custo decimal para exibição em reais.
   *
   * A conversão numérica acontece apenas para apresentação.
   * O valor original continua armazenado como string.
   */
  /**
   * Recalcula os custos do orçamento no budget-engine. O orçamento
   * guarda só código, data de referência e fator de cada composição;
   * os custos vêm deste cálculo, ao abrir a tela e a cada inclusão.
   */
  /**
   * Os atalhos BDI e NER do menu lateral abrem esta tela com #bdi ou
   * #ner: depois de carregar, a seção vai para o topo. Um clique no menu
   * com a tela já aberta só muda o fragmento.
   */
  private scrollToFragment(): void {

    const fragments = this.route.fragment;

    if (!fragments || this.fragmentSubscribed) {
      return;
    }

    this.fragmentSubscribed = true;

    fragments.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(fragment => {

      if (!fragment || typeof document === 'undefined') {
        return;
      }

      // Depois do desenho da tela, para a seção existir.
      setTimeout(() =>
        document.getElementById(fragment)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      );

    });

  }

  private fragmentSubscribed = false;


  /**
   * O orçamento guarda só o código de cada composição: a descrição vem do
   * catálogo SICRO (pricebook-engine), na data-base de referência dela.
   * Sem resposta do catálogo, a tela continua mostrando o código.
   */
  private loadCompositionDescriptions(): void {

    const compositions =
      this.budget?.services.flatMap(service => service.compositions) ?? [];

    if (compositions.length === 0) {
      return;
    }

    this.sicroCatalog
      .byCodes(compositions.map(composition => composition.code))
      .subscribe({

        next: items => {

          const byCode = new Map(items.map(item => [item.code, item]));

          for (const composition of compositions) {

            const item = byCode.get(composition.code);

            const description = item
              ? sicroDescription(item, composition.referenceBaseDate)
              : '';

            if (description) {
              composition.description = description;
            }

          }

        },

        error: (error: unknown) => {
          console.error('Erro ao buscar as descrições das composições:', error);
        }

      });

  }


  calculateCosts(): void {

    const budget = this.budget;

    const hasCompositions =
      budget?.services.some(service => service.compositions.length > 0);

    if (!budget) {
      return;
    }

    if (!hasCompositions) {

      // Sem composição, não há o que calcular (nem custo antigo a manter).
      budget.totalCost = NOT_CALCULATED;

      budget.totalPrice = NOT_CALCULATED;

      budget.totalBdi = NOT_CALCULATED;

      this.costErrors = [];

      this.costWarnings = [];

      return;

    }

    this.isCalculatingCosts = true;

    this.costErrors = [];

    this.projectService.calculateBudget(budget).subscribe({

      next: result => {

        this.costErrors = result.calculated ? [] : result.issues;

        this.costWarnings = result.warnings;

        this.isCalculatingCosts = false;

      },

      error: (error: unknown) => {

        this.costErrors = [apiErrorMessage(error)];

        this.isCalculatingCosts = false;

      }

    });

  }


  formatMoney(value: string): string {

    const normalizedValue = value.trim();

    if (
      normalizedValue.startsWith('R$') ||
      normalizedValue === '—'
    ) {

      return normalizedValue;

    }

    const amount = Number(normalizedValue);

    if (!Number.isFinite(amount)) {
      return value;
    }

    return new Intl.NumberFormat(
      'pt-BR',
      {
        style: 'currency',
        currency: 'BRL'
      }
    ).format(amount);

  }


  /**
   * Normaliza datas DD/MM/AAAA ou AAAA-MM-DD
   * para o formato ISO exigido pela API.
   */
  private normalizeDateForApi(
    value: string
  ): string {

    const normalizedValue = value.trim();


    const isoMatch =
      /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        normalizedValue
      );

    if (isoMatch) {

      return this.validateIsoDate(
        normalizedValue
      );

    }


    const brazilianMatch =
      /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(
        normalizedValue
      );

    if (brazilianMatch) {

      const isoDate =
        `${brazilianMatch[3]}-${brazilianMatch[2]}-${brazilianMatch[1]}`;

      return this.validateIsoDate(isoDate);

    }


    throw new Error(
      `Data inválida: "${value}". Utilize DD/MM/AAAA ou AAAA-MM-DD.`
    );

  }


  /**
   * Verifica se a data ISO representa uma data válida.
   */
  private validateIsoDate(
    value: string
  ): string {

    const match =
      /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {

      throw new Error(
        `Data inválida: "${value}".`
      );

    }


    const year = Number(match[1]);

    const month = Number(match[2]);

    const day = Number(match[3]);


    const date =
      new Date(
        Date.UTC(
          year,
          month - 1,
          day
        )
      );


    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {

      throw new Error(
        `A data "${value}" não é válida.`
      );

    }


    return value;

  }


  /**
   * Converte datas ISO para DD/MM/AAAA na interface.
   *
   * Datas que já estão no formato brasileiro são preservadas.
   */
  private formatDateForDisplay(
    value: string
  ): string {

    if (
      /^\d{2}\/\d{2}\/\d{4}$/.test(value)
    ) {

      return value;

    }


    const match =
      /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {
      return value;
    }


    return `${match[3]}/${match[2]}/${match[1]}`;

  }


  /**
   * Converte erros HTTP ou de validação em mensagens
   * que possam ser apresentadas no formulário.
   */
  private getCalculationErrorMessage(
    error: unknown
  ): string {

    if (error instanceof HttpErrorResponse) {

      const detail = error.error?.detail;

      if (typeof detail === 'string') {
        return detail;
      }

      if (
        typeof error.error === 'string' &&
        error.error.trim()
      ) {

        return error.error;

      }

      if (error.status === 0) {

        return (
          'Não foi possível conectar ao Manifold API. ' +
          'Verifique se o backend está disponível.'
        );

      }

      return (
        `Não foi possível calcular a composição. ` +
        `Resposta HTTP ${error.status}.`
      );

    }


    if (error instanceof Error) {
      return error.message;
    }


    return 'Ocorreu um erro durante o cálculo da composição.';

  }


  toggleService(service: ServiceItem): void {

    if (
      this.expandedServiceCode === service.code
    ) {

      this.expandedServiceCode = null;

      return;

    }

    this.expandedServiceCode = service.code;

  }

}