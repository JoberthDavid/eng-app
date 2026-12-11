import {
  Component,
  inject
} from '@angular/core';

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
  Budget,
  BudgetBdi,
  ServiceItem,
  CompositionCatalogItem
} from '../../../models/budget.model';

import {
  Project
} from '../../../models/project.model';

import {
  ProjectService
} from '../../../services/project.service';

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


@Component({
  selector: 'app-budget-page',
  standalone: true,
  imports: [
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

  readonly bdiToLink = new FormControl<number | null>(null);


  constructor() {

    this.compositions =
      this.buildCompositionOptions();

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

        this.loadBdiCatalog();

        this.linkBdiCreatedOnBdiPage();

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

    this.showCreateServiceForm = true;

  }


  cancelCreateService(): void {

    this.showCreateServiceForm = false;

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

    this.projectService.addServiceToBudget(
      this.budget.id,
      this.serviceForm.getRawValue()
    ).subscribe({

      next: () => {

        this.showCreateServiceForm = false;

        this.isSavingService = false;

      },

      error: (error: unknown) => {

        this.serviceSaveError = apiErrorMessage(error);

        this.isSavingService = false;

      }

    });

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


  /**
   * Preenche a data de referência da composição selecionada.
   *
   * A data de referência não deve ser confundida com a
   * data-base monetária do projeto.
   *
   * O input HTML do tipo date utiliza o formato ISO.
   */
  onCompositionSelected(
    event: Event
  ): void {

    const select =
      event.target as HTMLSelectElement;

    const composition =
      this.compositions.find(
        item => item.code === select.value
      );

    this.compositionCalculationError = null;

    if (!composition) {

      this.compositionForm.controls.referenceDate.setValue('');

      return;

    }

    try {

      this.compositionForm.controls.referenceDate.setValue(
        this.normalizeDateForApi(
          composition.referenceDate
        )
      );

    } catch (error: unknown) {

      this.compositionForm.controls.referenceDate.setValue('');

      this.compositionCalculationError =
        this.getCalculationErrorMessage(error);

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
      this.compositions.find(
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