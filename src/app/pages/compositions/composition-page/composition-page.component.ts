import {
  Component,
  effect,
  OnDestroy,
  inject
} from '@angular/core';

import {
  ActivatedRoute,
  RouterLink
} from '@angular/router';

import {
  DecimalPipe
} from '@angular/common';

import {
  BudgetApiService
} from '../../../core/integrations/budget/budget-api.service';

import {
  ApiCompositionTransport
} from '../../../core/integrations/budget/budget-api.models';

import {
  catchError,
  forkJoin,
  of,
  Subscription
} from 'rxjs';

import {
  CompositionCalculationDetailResponse,
  CompositionCalculationRequest,
  CompositionSectionTotals
} from '../../../core/integrations/composition/composition.models';

import {
  CompositionService
} from '../../../core/integrations/composition/composition.service';

import {
  ProjectService
} from '../../../services/project.service';

import {
  CompositionTreeService
} from '../../../services/composition-tree.service';

import {
  CompositionNavigationService
} from '../../../services/composition-navigation.service';

import {
  CompositionTreeNode
} from '../../../models/composition-tree.model';

import {
  Budget,
  CompositionCatalogItem,
  CompositionItem
} from '../../../models/budget.model';

import {
  apiErrorMessage
} from '../../../core/api/api-error';

import {
  CompositionPanelComponent
} from '../../../components/composition-panel/composition-panel.component';

import {
  CompositionCatalogData,
  CompositionCatalogService
} from '../../../services/composition-catalog.service';

@Component({
    selector: 'app-composition-page',
    imports: [
        CompositionPanelComponent,
        DecimalPipe,
        RouterLink
    ],
    templateUrl: './composition-page.component.html',
    styleUrl: './composition-page.component.scss'
})
export class CompositionPageComponent
  implements OnDestroy {

  private readonly route =
    inject(ActivatedRoute);


  private readonly projectService =
    inject(ProjectService);


  private readonly compositionService =
    inject(CompositionService);


  private readonly compositionTreeService =
    inject(CompositionTreeService);


  private readonly compositionNavigationService =
    inject(CompositionNavigationService);

  private readonly compositionCatalogService =
      inject(CompositionCatalogService);

  readonly selectedNode =
    this.compositionNavigationService.selectedNode;


  readonly budgetId =
    this.route.snapshot.paramMap.get('budgetId');


  readonly compositionCode =
    this.route.snapshot.paramMap.get('code');

  /** Serviço de onde a composição foi aberta (?servico=): define as rotas. */
  readonly serviceId: string | null =
    this.route.snapshot.queryParamMap?.get('servico') ?? null;

  private readonly budgetApi =
    inject(BudgetApiService);

  /** Transporte da composição no orçamento (momento × preço por via). */
  transport: ApiCompositionTransport | null = null;

  transportError: string | null = null;


  budget: Budget | null =
    this.budgetId
      ? this.projectService.getBudgetById(
          this.budgetId
        )
      : null;


  composition: CompositionItem | null = null;


  compositionTree: CompositionTreeNode | null = null;

  calculation: CompositionCalculationDetailResponse | null = null;

  sectionTotals: CompositionSectionTotals | null = null;

  compositionCatalog: CompositionCatalogData | null = null;

  isCalculating = false;

  calculationError: string | null = null;

  selectedCalculation: CompositionCalculationDetailResponse | null = null;

  selectedSectionTotals: CompositionSectionTotals | null = null;

  selectedCompositionCatalog: CompositionCatalogData | null = null;

  isSelectedCompositionLoading = false;

  selectedCompositionError: string | null = null;

  private selectedCompositionSubscription: Subscription | null = null;


  constructor() {

    this.compositionNavigationService.setActiveTree(
      this.compositionTree
    );

    effect(() => {
      const selected = this.selectedNode();

      if (!selected || selected.referenceType === 'ROOT') {
        this.clearSelectedComposition();
        return;
      }

      this.loadSelectedComposition(selected);
    });

    this.loadContext();

  }

  /**
   * Usa o orçamento já carregado pela tela anterior; numa
   * navegação direta, busca-o no budget-engine antes de calcular.
   */
  private loadContext(): void {

    if (this.budget || !this.budgetId) {
      this.startWithBudget();
      return;
    }

    this.projectService.loadBudget(this.budgetId).subscribe({
      next: budget => {
        this.budget = budget;
        this.startWithBudget();
      },
      error: (error: unknown) => {
        this.calculationError = apiErrorMessage(error);
      }
    });

  }

  private startWithBudget(): void {

    this.composition =
      this.budgetId && this.compositionCode
        ? this.projectService.getCompositionByBudget(
            this.budgetId,
            this.compositionCode
          )
        : null;

    this.loadCompositionCatalog();

    this.calculateComposition();

    this.loadTransport();

  }

  /**
   * Transporte da composição no orçamento: no modo EMBEDDED ele entra no
   * custo unitário, como a seção de transporte do SICRO. Composição de
   * transporte importada (modo SERVICES) não tem transporte próprio: 404
   * esconde a seção.
   */
  private loadTransport(): void {

    if (!this.budgetId || !this.composition || this.composition.transportParentId) {
      return;
    }

    this.budgetApi
      .getCompositionTransport(this.budgetId, this.composition.code, {
        serviceId: this.serviceId,
        referenceBaseDate: this.composition.referenceDate
      })
      .subscribe({
        next: transport => {
          this.transport = transport.lines.length ? transport : null;
        },
        error: (error: { status?: number }) => {
          this.transport = null;
          this.transportError = error?.status === 404
            ? null
            : apiErrorMessage(error);
        }
      });

  }

  get hasLinesWithoutRoute(): boolean {
    return !!this.transport?.lines.some(line => !line.has_route);
  }

  /** Custo unitário da composição somado ao transporte (modo EMBEDDED). */
  get unitCostWithTransport(): number | null {

    if (!this.calculation || !this.transport || this.transport.mode !== 'EMBEDDED') {
      return null;
    }

    return Number(this.calculation.unit_cost) + Number(this.transport.transport_unit_cost);

  }

  private loadCompositionCatalog(): void {

    if (!this.composition) {
      this.compositionCatalog = null;
      return;
    }

    this.compositionCatalogService
      .getCompositionByCode(
        this.composition.code,
        this.composition.referenceDate
      )
      .subscribe({
        next: catalog => {
          this.compositionCatalog = catalog;
        },

        error: error => {
          console.error(
            'Erro ao carregar catálogo da composição:',
            error
          );

          this.compositionCatalog = null;
        }
      });

  }

  private calculateComposition(): void {

    if (
      !this.composition ||
      !this.budget
    ) {

      this.calculationError =
        'Não foi possível determinar o contexto da composição.';

      return;

    }

    const composition = this.composition;

    const request = this.createCalculationRequest(composition);

    if (!request) {
      this.calculationError =
        'Não foi possível determinar o contexto da composição.';
      return;
    }


    this.isCalculating = true;

    this.calculationError = null;


    this.compositionService
      .calculateDetail(request)
      .subscribe({

          next: response => {

            this.calculation =
              response;

            this.sectionTotals =
              this.calculateSectionTotals(response);

            this.compositionTree =
              this.compositionTreeService.buildTreeFromReferences(
                composition,
                response.detail.composition_references
              );

            this.compositionNavigationService.setActiveTree(
              this.compositionTree
            );

            this.isCalculating = false;

          },


        error: error => {

          console.error(
            'Erro ao calcular composição:',
            error
          );

          this.calculationError =
            'Não foi possível calcular a composição.';

          this.isCalculating = false;

        }

      });

  }

  private loadSelectedComposition(
    node: CompositionTreeNode
  ): void {
    this.selectedCompositionSubscription?.unsubscribe();

    this.selectedCalculation = null;
    this.selectedSectionTotals = null;
    this.selectedCompositionCatalog = null;
    this.selectedCompositionError = null;

    const request = this.createCalculationRequest(node.composition);

    if (!request) {
      this.selectedCompositionError =
        'Não foi possível determinar o contexto da composição selecionada.';
      return;
    }

    this.isSelectedCompositionLoading = true;

    this.selectedCompositionSubscription = forkJoin({
      catalog: this.compositionCatalogService
        .getCompositionByCode(
          node.composition.code,
          node.composition.referenceDate
        )
        .pipe(
          catchError(error => {
            console.error(
              'Erro ao carregar catálogo da composição selecionada:',
              error
            );

            return of(null);
          })
        ),
      calculation: this.compositionService.calculateDetail(request)
    }).subscribe({
      next: response => {
        this.selectedCompositionCatalog = response.catalog;
        this.selectedCalculation = response.calculation;
        this.selectedSectionTotals =
          this.calculateSectionTotals(response.calculation);

        if (this.compositionTree) {
          this.compositionTree =
            this.compositionTreeService.replaceNodeChildren(
              this.compositionTree,
              node,
              response.calculation.detail.composition_references
            );

          this.compositionNavigationService.updateActiveTree(
            this.compositionTree
          );
        }

        this.isSelectedCompositionLoading = false;
      },
      error: error => {
        console.error(
          'Erro ao carregar composição selecionada:',
          error
        );

        this.selectedCompositionError =
          'Não foi possível carregar os detalhes da composição selecionada.';
        this.isSelectedCompositionLoading = false;
      }
    });
  }

  private clearSelectedComposition(): void {
    this.selectedCompositionSubscription?.unsubscribe();
    this.selectedCompositionSubscription = null;

    this.selectedCalculation = null;
    this.selectedSectionTotals = null;
    this.selectedCompositionCatalog = null;
    this.selectedCompositionError = null;
    this.isSelectedCompositionLoading = false;
  }

  private createCalculationRequest(
    composition: Pick<CompositionCatalogItem, 'code' | 'referenceDate'>
  ): CompositionCalculationRequest | null {
    if (!this.budget) {
      return null;
    }

    return {
      composition_code: composition.code,
      source_file_uf: this.budget.sourceFileUf,
      type_system: this.budget.typeSystem,
      methodology: this.budget.methodology,
      monetary_base_date: this.normalizeDateForApi(
        this.budget.monetaryBaseDate
      ),
      reference_base_date: this.normalizeDateForApi(
        composition.referenceDate
      )
    };
  }

  private calculateSectionTotals(
    response: CompositionCalculationDetailResponse
  ): CompositionSectionTotals {
    const sumLineCosts = (
      lines: Array<{ line_cost: string }>
    ): number | null => {
      let total = 0;

      for (const line of lines) {
        const lineCost = Number(line.line_cost);

        if (!Number.isFinite(lineCost)) {
          return null;
        }

        total += lineCost;
      }

      return total;
    };

    const compositionReferences =
      response.detail.composition_references;

    return {
      equipment: sumLineCosts(response.detail.equipment),
      labor: sumLineCosts(response.detail.labor),
      materials: sumLineCosts(response.detail.materials),
      auxiliaryCompositions: sumLineCosts(
        compositionReferences.filter(reference => reference.group === 'AX')
      ),
      fixedTimeCompositions: sumLineCosts(
        compositionReferences.filter(reference => reference.group === 'TF')
      )
    };
  }


  private normalizeDateForApi(
    value: string
  ): string {

    const normalizedValue =
      value.trim();


    const isoMatch =
      /^(\d{4})-(\d{2})-(\d{2})$/.exec(
        normalizedValue
      );


    if (isoMatch) {
      return normalizedValue;
    }


    const brazilianMatch =
      /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(
        normalizedValue
      );


    if (brazilianMatch) {

      return (
        `${brazilianMatch[3]}-` +
        `${brazilianMatch[2]}-` +
        `${brazilianMatch[1]}`
      );

    }


    throw new Error(
      `Data inválida: "${value}".`
    );

  }


  ngOnDestroy(): void {

    this.selectedCompositionSubscription?.unsubscribe();

    this.compositionNavigationService.clear();

  }


  get childNode(): CompositionTreeNode | null {
    const selected = this.selectedNode();

    return selected && selected.referenceType !== 'ROOT'
      ? selected
      : null;

  }

}
