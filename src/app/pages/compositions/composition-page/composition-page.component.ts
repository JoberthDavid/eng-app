import {
  Component,
  DestroyRef,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute, Router } from '@angular/router';


import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { formatDate } from '../../../core/format/format';

import {
  ApiBudgetCalculationData,
  ApiCompositionTransport,
} from '../../../core/integrations/budget/budget-api.models';

import { catchError, combineLatest, forkJoin, of, Subscription } from 'rxjs';

import {
  CompositionCalculationDetailResponse,
  CompositionCalculationRequest,
  CompositionSectionTotals,
} from '../../../core/integrations/composition/composition.models';

import { CompositionService } from '../../../core/integrations/composition/composition.service';

import { ProjectService } from '../../../services/project.service';

import {
  CompositionTreeService,
  childBySegment,
} from '../../../services/composition-tree.service';

import { CompositionTreeNode } from '../../../models/composition-tree.model';

import {
  Budget,
  CompositionCatalogItem,
  CompositionItem,
  ServiceItem,
} from '../../../models/budget.model';

import { apiErrorMessage } from '../../../core/api/api-error';

import { CompositionPanelComponent } from '../../../components/composition-panel/composition-panel.component';

import { CompositionTreeComponent } from '../../../components/composition-tree/composition-tree.component';

import {
  CompositionCatalogData,
  CompositionCatalogService,
} from '../../../services/composition-catalog.service';
import { refreshView } from '../../../core/view/refresh-view';

import { AuthService } from '../../../core/auth/auth.service';

import { CompositionStructureEditorComponent } from '../../../components/composition-structure-editor/composition-structure-editor.component';

/** Caminho do nó escolhido na estrutura (?no=0307731.4011209). */
export function treePathFromParam(value: string | null): string[] {
  return (value ?? '')
    .split('.')
    .map((code) => code.trim())
    .filter((code) => code.length > 0);
}

/**
 * Composição do orçamento: a principal, a estrutura (auxiliares e tempos
 * fixos, em qualquer nível) e a auxiliar escolhida nela.
 *
 * Tudo vem da URL: /orcamentos/:budgetId/composicoes/:code?servico=&no=.
 * O Angular reaproveita esta tela quando só os parâmetros mudam, então ela
 * acompanha os parâmetros em vez de lê-los uma vez.
 */
const EMPTY_CODES: ReadonlySet<string> = new Set<string>();

@Component({
  selector: 'app-composition-page',
  imports: [CompositionPanelComponent, CompositionTreeComponent, CompositionStructureEditorComponent],
  templateUrl: './composition-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './composition-page.component.scss',
})
export class CompositionPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly route = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly projectService = inject(ProjectService);

  private readonly compositionService = inject(CompositionService);

  private readonly compositionTreeService = inject(CompositionTreeService);

  private readonly compositionCatalogService = inject(
    CompositionCatalogService,
  );

  private readonly budgetApi = inject(BudgetApiService);

  private readonly auth = inject(AuthService);

  budgetId: string | null = null;

  compositionCode: string | null = null;

  /** Serviço de onde a composição foi aberta (?servico=): define as rotas. */
  serviceId: string | null = null;

  /** FIT do serviço (fração); null = não entra no cálculo. */
  fitPercentage: string | null = null;

  /**
   * 13: valores de insumo e estruturas do orçamento (com as cópias da
   * finalização), mandados no corpo do cálculo; null fora do orçamento,
   * sem permissão ou com erro (custo referencial do SICRO).
   */
  calculationData: ApiBudgetCalculationData | null = null;

  /** Por que os dados do orçamento não vieram (o cálculo segue sem eles). */
  calculationDataError: string | null = null;

  /**
   * UC-19: códigos próprios do cálculo: insumos marcados como próprios e
   * composições enviadas pelo orçamento fora do padrão do SICRO (7 dígitos).
   */
  ownCodes: ReadonlySet<string> = EMPTY_CODES;

  private ownCodesOf(data: ApiBudgetCalculationData | null): ReadonlySet<string> {
    if (!data) {
      return EMPTY_CODES;
    }
    const codes = new Set(data.input_values.filter((item) => item.own).map((item) => item.code));
    for (const structures of Object.values(data.compositions_by_base_date)) {
      for (const structure of structures) {
        const code = String(structure['generic_item'] ?? '');
        if (code && !/^\d{7}$/.test(code)) {
          codes.add(code);
        }
      }
    }
    return codes;
  }

  /** Transporte da composição no orçamento (momento × preço por via). */
  transport: ApiCompositionTransport | null = null;

  transportError: string | null = null;

  budget: Budget | null = null;

  composition: CompositionItem | null = null;

  compositionTree: CompositionTreeNode | null = null;

  calculation: CompositionCalculationDetailResponse | null = null;

  sectionTotals: CompositionSectionTotals | null = null;

  compositionCatalog: CompositionCatalogData | null = null;

  isCalculating = false;

  calculationError: string | null = null;

  /** Nó escolhido na estrutura (?no=); vazio é a própria principal. */
  selectedPath: string[] = [];

  selectedCalculation: CompositionCalculationDetailResponse | null = null;

  selectedSectionTotals: CompositionSectionTotals | null = null;

  selectedCompositionCatalog: CompositionCatalogData | null = null;

  isSelectedCompositionLoading = false;

  selectedCompositionError: string | null = null;

  /** Cargas da composição aberta: canceladas ao trocar de composição. */
  private contextSubscriptions = new Subscription();

  private selectedCompositionSubscription: Subscription | null = null;

  /** Caminho cujo cálculo está na tela (ou sendo buscado). */
  private selectedLoadedKey: string | null = null;

  /** Nós cujos filhos já foram buscados (caminho com pontos). */
  private readonly expandedPaths = new Set<string>();

  private readonly expandingPaths = new Set<string>();

  constructor() {
    const subscription = combineLatest([
      this.route.paramMap,
      this.route.queryParamMap,
    ]).subscribe(([params, query]) => {
      const budgetId = params.get('budgetId');
      const code = params.get('code');
      const serviceId = query.get('servico');

      if (
        budgetId !== this.budgetId ||
        code !== this.compositionCode ||
        serviceId !== this.serviceId
      ) {
        this.open(budgetId, code, serviceId);
      }

      this.selectedPath = treePathFromParam(query.get('no'));
      this.applySelection();
      this.cdr.markForCheck();
    });

    inject(DestroyRef).onDestroy(() => {
      subscription.unsubscribe();
      this.contextSubscriptions.unsubscribe();
      this.selectedCompositionSubscription?.unsubscribe();
    });
  }

  /** Abre outra composição: descarta tudo da anterior. */
  private open(
    budgetId: string | null,
    code: string | null,
    serviceId: string | null,
  ): void {
    this.contextSubscriptions.unsubscribe();
    this.contextSubscriptions = new Subscription();
    this.clearSelectedComposition();
    this.expandedPaths.clear();
    this.expandingPaths.clear();

    this.budgetId = budgetId;
    this.compositionCode = code;
    this.serviceId = serviceId;

    this.transport = null;
    this.transportError = null;
    this.composition = null;
    this.compositionTree = null;
    this.calculation = null;
    this.sectionTotals = null;
    this.compositionCatalog = null;
    this.isCalculating = false;
    this.calculationError = null;

    this.budget = budgetId ? this.projectService.getBudgetById(budgetId) : null;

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

    this.isCalculating = true;

    this.contextSubscriptions.add(
      this.projectService.loadBudget(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
        next: (budget) => {
          this.budget = budget;
          this.startWithBudget();
        },
        error: (error: unknown) => {
          this.isCalculating = false;
          this.calculationError = apiErrorMessage(error);
        },
      }),
    );
  }

  private startWithBudget(): void {
    // A mesma composição pode estar em dois serviços: vale a do ?servico=.
    this.composition =
      this.service?.compositions.find(
        (item) => item.code === this.compositionCode,
      ) ??
      (this.budgetId && this.compositionCode
        ? this.projectService.getCompositionByBudget(
            this.budgetId,
            this.compositionCode,
          )
        : null);

    this.loadCompositionCatalog();

    this.loadBudgetDataThenCalculate();

    this.loadTransport();
  }

  /**
   * FIT do orçamento (UC9): entra no cálculo quando a composição está
   * marcada no orçamento (fitApplies). Sem a marca, sem permissão ou com
   * erro, calcula sem FIT (custo referencial).
   */
  private loadBudgetDataThenCalculate(): void {
    this.calculationData = null;
    this.calculationDataError = null;
    this.ownCodes = EMPTY_CODES;

    if (!this.budgetId || !this.auth.can('budget-engine/consultar-dados-calculo-orcamento')) {
      this.loadFitThenCalculate();
      return;
    }

    this.isCalculating = true;

    this.contextSubscriptions.add(
      this.budgetApi
        .getCalculationData(this.budgetId)
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (data) => {
            this.calculationData = data;
            this.ownCodes = this.ownCodesOf(data);
            if (!this.compositionCatalog) {
              this.compositionCatalog = this.ownRootCatalog();
              this.describeTreeRoot();
            }
            this.loadFitThenCalculate();
          },
          error: (error: unknown) => {
            this.calculationDataError = apiErrorMessage(error);
            this.loadFitThenCalculate();
          },
        }),
    );
  }

  /**
   * Mensagem do erro do cálculo: o motivo dado pelo motor e, quando houver,
   * por que os dados do orçamento não vieram e os avisos deles (insumo
   * próprio ou frete sem preço etc.).
   */
  private calculationFailure(error: unknown): string {
    const detail = apiErrorMessage(error);
    const parts = [`Não foi possível calcular a composição: ${detail}`];
    const missing = /No monetary values? (?:found|matches)[^:]*:\s*([A-Z0-9._/-]+)/i.exec(detail)?.[1];
    if (missing) {
      parts.push(
        `O insumo ${missing} não tem preço no SICRO da UF e data-base do orçamento nem valor informado: ` +
          'informe o valor em Preços › Valores de insumo (com grupo e unidade).',
      );
    }
    if (this.calculationDataError) {
      parts.push(`Os dados do orçamento não carregaram: ${this.calculationDataError}`);
    }
    const warnings = this.calculationData?.warnings ?? [];
    if (warnings.length) {
      parts.push(`Avisos do orçamento: ${warnings.slice(0, 5).join(' · ')}`);
    }
    return parts.join(' — ');
  }

  /** "Finalizado em 18/12/2026", quando o orçamento está finalizado. */
  get finalizedOn(): string {
    const at = this.calculationData?.finalization?.finalized_at;
    return at ? formatDate(at.slice(0, 10)) : '';
  }

  private loadFitThenCalculate(): void {
    this.fitPercentage = null;

    if (
      !this.budgetId ||
      !this.composition?.fitApplies ||
      !this.auth.can('budget-engine/consultar-fit-orcamento')
    ) {
      this.calculateComposition();
      return;
    }

    this.isCalculating = true;

    this.contextSubscriptions.add(
      this.budgetApi
        .getFit(Number(this.budgetId))
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (fit) => {
            this.fitPercentage =
              Number(fit.result.fit) > 0 ? fit.result.fit : null;
            this.calculateComposition();
          },
          error: () => this.calculateComposition(),
        }),
    );
  }

  /** Serviço de onde a composição foi aberta, para o subtítulo. */
  get service(): ServiceItem | null {
    if (!this.serviceId || !this.budget) {
      return null;
    }

    return (
      this.budget.services.find((service) => service.id === this.serviceId) ??
      null
    );
  }

  /** Código da auxiliar escolhida (sem o ~2 das repetidas). */
  get selectedCode(): string {
    const last = this.selectedPath[this.selectedPath.length - 1] ?? '';
    return last.split('~')[0];
  }

  /** Descrição: a do orçamento ou, antes do cálculo, a do catálogo. */
  get description(): string | null {
    const own = this.composition?.description?.trim();

    if (own && own !== this.composition?.code) {
      return own;
    }

    return this.compositionCatalog?.description?.trim() || null;
  }

  /** A estrutura só aparece quando há auxiliares ou tempos fixos. */
  get hasStructure(): boolean {
    return !!this.compositionTree?.children.length;
  }

  get selectedPathKey(): string {
    return this.selectedPath.join('.');
  }

  /** Escolher um nó muda só ?no= (o voltar do navegador volta a escolha). */
  selectPath(path: string): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { no: path || null },
      queryParamsHandling: 'merge',
    });
  }

  /**
   * Transporte da composição no orçamento: no modo EMBEDDED ele entra no
   * custo unitário, como a seção de transporte do SICRO. Composição de
   * transporte importada (modo SERVICES) não tem transporte próprio: 404
   * esconde a seção.
   */
  private loadTransport(): void {
    if (
      !this.budgetId ||
      !this.composition ||
      this.composition.transportParentId
    ) {
      return;
    }

    this.contextSubscriptions.add(
      this.budgetApi
        .getCompositionTransport(this.budgetId, this.composition.code, {
          serviceId: this.serviceId,
          referenceBaseDate: this.composition.referenceDate,
        })
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (transport) => {
            this.transport = transport.lines.length ? transport : null;
          },
          error: (error: { status?: number }) => {
            this.transport = null;
            this.transportError =
              error?.status === 404 ? null : apiErrorMessage(error);
          },
        }),
    );
  }

  /** Custo unitário da composição somado ao transporte (modo EMBEDDED). */
  get unitCostWithTransport(): number | null {
    if (
      !this.calculation ||
      !this.transport ||
      this.transport.mode !== 'EMBEDDED'
    ) {
      return null;
    }

    return (
      Number(this.calculation.unit_cost) +
      Number(this.transport.transport_unit_cost)
    );
  }

  /**
   * A raiz da estrutura leva a descrição do catálogo quando a do orçamento
   * é só o código. Catálogo e cálculo chegam em qualquer ordem.
   */
  private describeTreeRoot(): void {
    const tree = this.compositionTree;
    const description = this.description;

    if (!tree || !description || tree.composition.description === description) {
      return;
    }

    this.compositionTree = {
      ...tree,
      composition: { ...tree.composition, description },
    };
  }

  /** Cabeçalho da composição raiz quando o SICRO não a tem (própria, UC-19). */
  private ownRootCatalog(): CompositionCatalogData | null {
    return this.composition ? this.structureCatalog(this.composition.code, this.composition.referenceDate) : null;
  }

  /**
   * Cabeçalho (descrição, unidade, produção, FIC) tirado da estrutura que o
   * orçamento manda ao cálculo: serve à composição própria, que o catálogo
   * do SICRO não tem.
   */
  private structureCatalog(code: string, referenceDate: string): CompositionCatalogData | null {
    const data = this.calculationData;
    if (!data) {
      return null;
    }
    let base: string;
    try {
      base = this.normalizeDateForApi(referenceDate);
    } catch {
      return null;
    }
    const structure = (data.compositions_by_base_date[base] ?? []).find((item) => item['generic_item'] === code);
    if (!structure) {
      return null;
    }
    return {
      id: 0,
      code,
      description: String(structure['generic_description'] ?? ''),
      unit: String(structure['unit'] ?? ''),
      fic: Number(structure['fic'] ?? 0),
      production: Number(structure['production'] ?? 0),
    };
  }

  private loadCompositionCatalog(): void {
    if (!this.composition) {
      this.compositionCatalog = null;
      return;
    }

    this.contextSubscriptions.add(
      this.compositionCatalogService
        .getCompositionByCode(
          this.composition.code,
          this.composition.referenceDate,
        )
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (catalog) => {
            this.compositionCatalog = catalog ?? this.ownRootCatalog();
            this.describeTreeRoot();
          },

          error: () => {
            this.compositionCatalog = this.ownRootCatalog();
            this.describeTreeRoot();
          },
        }),
    );
  }

  private calculateComposition(): void {
    if (!this.composition || !this.budget) {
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

    this.contextSubscriptions.add(
      this.compositionService.calculateDetail(request).pipe(refreshView(this.cdr)).subscribe({
        next: (response) => {
          this.calculation = response;

          this.sectionTotals = this.calculateSectionTotals(response);

          this.compositionTree =
            this.compositionTreeService.buildTreeFromReferences(
              composition,
              response.detail.composition_references,
            );
          this.describeTreeRoot();
          this.expandedPaths.add('');

          this.isCalculating = false;

          this.applySelection();
        },

        error: (error: unknown) => {
          // Sem o resultado anterior na tela: ele não vale mais.
          this.calculation = null;
          this.calculationError = this.calculationFailure(error);

          this.isCalculating = false;
        },
      }),
    );
  }

  /**
   * Mostra o nó de ?no=. Num link direto para um neto, os filhos de cada
   * nível ainda não existem: busca nível a nível e tenta de novo.
   */
  private applySelection(): void {
    const tree = this.compositionTree;
    const path = this.selectedPath;
    const key = path.join('.');

    if (!tree) {
      return;
    }

    if (path.length === 0) {
      this.clearSelectedComposition();
      return;
    }

    for (let depth = 0; depth < path.length; depth += 1) {
      const parentPath = path.slice(0, depth);
      const parentKey = parentPath.join('.');
      const parent = this.compositionTreeService.findByPath(tree, parentPath);

      if (!parent) {
        return;
      }

      const child = childBySegment(parent, path[depth]);

      if (child) {
        continue;
      }

      if (this.expandedPaths.has(parentKey)) {
        // O código não existe neste ramo: link velho ou digitado errado.
        this.clearSelectedComposition();
        this.selectedCompositionError = `A composição ${path[depth].split('~')[0]} não faz parte desta estrutura.`;
        this.selectedLoadedKey = key;
        return;
      }

      this.expandPath(parentPath, parent);
      return;
    }

    if (this.selectedLoadedKey === key) {
      return;
    }

    const node = this.compositionTreeService.findByPath(tree, path);

    if (node) {
      this.loadSelectedComposition(path, node);
    }
  }

  /** Busca os filhos de um nó intermediário do caminho. */
  private expandPath(path: string[], node: CompositionTreeNode): void {
    const key = path.join('.');

    if (this.expandingPaths.has(key)) {
      return;
    }

    const request = this.createCalculationRequest(node.composition);

    if (!request) {
      return;
    }

    this.expandingPaths.add(key);
    this.isSelectedCompositionLoading = true;

    this.contextSubscriptions.add(
      this.compositionService.calculateDetail(request).pipe(refreshView(this.cdr)).subscribe({
        next: (response) => {
          this.expandingPaths.delete(key);
          this.storeChildren(path, response);
          this.applySelection();
        },
        error: () => {
          this.expandingPaths.delete(key);
          this.isSelectedCompositionLoading = false;
          this.selectedCompositionError =
            'Não foi possível carregar a estrutura da composição selecionada.';
        },
      }),
    );
  }

  private storeChildren(
    path: string[],
    response: CompositionCalculationDetailResponse,
  ): void {
    if (!this.compositionTree) {
      return;
    }

    this.compositionTree = this.compositionTreeService.replaceChildrenAt(
      this.compositionTree,
      path,
      response.detail.composition_references,
    );
    this.expandedPaths.add(path.join('.'));
  }

  private loadSelectedComposition(
    path: string[],
    node: CompositionTreeNode,
  ): void {
    this.selectedCompositionSubscription?.unsubscribe();

    this.selectedLoadedKey = path.join('.');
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
          node.composition.referenceDate,
        )
        .pipe(catchError(() => of(null))),
      calculation: this.compositionService.calculateDetail(request),
    }).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.selectedCompositionCatalog =
          response.catalog ?? this.structureCatalog(node.composition.code, node.composition.referenceDate);
        this.selectedCalculation = response.calculation;
        this.selectedSectionTotals = this.calculateSectionTotals(
          response.calculation,
        );

        if (!this.expandedPaths.has(path.join('.'))) {
          this.storeChildren(path, response.calculation);
        }

        this.isSelectedCompositionLoading = false;
      },
      error: () => {
        this.selectedCompositionError =
          'Não foi possível carregar os detalhes da composição selecionada.';
        this.isSelectedCompositionLoading = false;
      },
    });
  }

  private clearSelectedComposition(): void {
    this.selectedCompositionSubscription?.unsubscribe();
    this.selectedCompositionSubscription = null;
    this.selectedLoadedKey = null;

    this.selectedCalculation = null;
    this.selectedSectionTotals = null;
    this.selectedCompositionCatalog = null;
    this.selectedCompositionError = null;
    this.isSelectedCompositionLoading = false;
  }

  private createCalculationRequest(
    composition: Pick<CompositionCatalogItem, 'code' | 'referenceDate'>,
  ): CompositionCalculationRequest | null {
    if (!this.budget) {
      return null;
    }

    const referenceBaseDate = this.normalizeDateForApi(composition.referenceDate);
    const inputValues = this.calculationData?.input_values ?? [];
    const structures = this.calculationData?.compositions_by_base_date[referenceBaseDate] ?? [];

    return {
      composition_code: composition.code,
      source_file_uf: this.budget.sourceFileUf,
      type_system: this.budget.typeSystem,
      methodology: this.budget.methodology,
      monetary_base_date: this.normalizeDateForApi(
        this.budget.monetaryBaseDate,
      ),
      reference_base_date: referenceBaseDate,
      ...(this.fitPercentage ? { fit_percentage: this.fitPercentage } : {}),
      ...(inputValues.length ? { input_values: inputValues } : {}),
      ...(structures.length ? { compositions: structures } : {}),
    };
  }

  private calculateSectionTotals(
    response: CompositionCalculationDetailResponse,
  ): CompositionSectionTotals {
    const sumLineCosts = (
      lines: Array<{ line_cost: string }>,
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

    const compositionReferences = response.detail.composition_references;

    return {
      equipment: sumLineCosts(response.detail.equipment),
      labor: sumLineCosts(response.detail.labor),
      materials: sumLineCosts(response.detail.materials),
      auxiliaryCompositions: sumLineCosts(
        compositionReferences.filter((reference) => reference.group === 'AX'),
      ),
      fixedTimeCompositions: sumLineCosts(
        compositionReferences.filter((reference) => reference.group === 'TF'),
      ),
    };
  }

  private normalizeDateForApi(value: string): string {
    const normalizedValue = value.trim();

    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalizedValue);

    if (isoMatch) {
      return normalizedValue;
    }

    const brazilianMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(normalizedValue);

    if (brazilianMatch) {
      return (
        `${brazilianMatch[3]}-` +
        `${brazilianMatch[2]}-` +
        `${brazilianMatch[1]}`
      );
    }

    throw new Error(`Data inválida: "${value}".`);
  }

  /**
   * Composição cuja estrutura o orçamento edita aqui: a escolhida na
   * estrutura ou, sem escolha, a principal. Só as do SICRO (7 dígitos):
   * a composição própria tem tela própria (UC-19).
   */
  get structureTarget(): { budgetId: string; code: string; referenceBaseDate: string } | null {
    const composition = this.selectedPath.length ? this.childNode?.composition : this.composition;
    if (!composition && (this.isCalculating || this.isSelectedCompositionLoading)) {
      // Recalculando (estrutura gravada): o editor fica, com a mensagem.
      return this.lastStructureTarget?.budgetId === this.budgetId ? this.lastStructureTarget : null;
    }
    if (!this.budgetId || !composition || !/^\d{7}$/.test(composition.code)) {
      return null;
    }
    let referenceBaseDate: string;
    try {
      referenceBaseDate = this.normalizeDateForApi(composition.referenceDate);
    } catch {
      return null;
    }
    const target = { budgetId: this.budgetId, code: composition.code, referenceBaseDate };
    const previous = this.lastStructureTarget;
    if (
      previous?.budgetId === target.budgetId &&
      previous.code === target.code &&
      previous.referenceBaseDate === target.referenceBaseDate
    ) {
      return previous;
    }
    this.lastStructureTarget = target;
    return target;
  }

  private lastStructureTarget: { budgetId: string; code: string; referenceBaseDate: string } | null = null;

  /** Estrutura gravada ou apagada: recalcula a composição com a nova estrutura. */
  structureChanged(): void {
    this.open(this.budgetId, this.compositionCode, this.serviceId);
    this.cdr.markForCheck();
  }

  /** Nó escolhido na estrutura (fora a própria principal). */
  get childNode(): CompositionTreeNode | null {
    if (!this.compositionTree || this.selectedPath.length === 0) {
      return null;
    }

    return this.compositionTreeService.findByPath(
      this.compositionTree,
      this.selectedPath,
    );
  }

  /** Há algo a mostrar no painel da composição escolhida. */
  get hasSelectedPanel(): boolean {
    return (
      this.selectedPath.length > 0 &&
      (!!this.childNode ||
        this.isSelectedCompositionLoading ||
        !!this.selectedCompositionError)
    );
  }
}
