import {
  Component,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { Observable, filter, forkJoin, switchMap, tap } from 'rxjs';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { IconComponent } from '../../../components/icon/icon.component';
import { decimalValue } from '../../budget-mobilization/budget-mobilization-page.component';

import {
  BUDGET_STATUS_LABELS,
  Budget,
  BudgetStatus,
  QuantitySource,
  ServiceGroup,
  ServiceItem,
  CompositionCatalogItem,
  CompositionItem,
} from '../../../models/budget.model';

import { Project } from '../../../models/project.model';

import { ProjectService } from '../../../services/project.service';
import { NOT_CALCULATED } from '../../../core/integrations/budget/budget-api.mapper';
import { ApiBudgetInput } from '../../../core/integrations/budget/budget-api.models';

import { apiErrorMessage } from '../../../core/api/api-error';

import { AuthService } from '../../../core/auth/auth.service';

import {
  SicroCompositionCatalogService,
  sicroDescription,
} from '../../../services/sicro-composition-catalog.service';
import { formatDate, formatMoney, formatMonthYear, formatNumber } from '../../../core/format/format';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { BudgetCompositionFormComponent } from './composition-form/budget-composition-form.component';
import { BudgetEditFormComponent } from './edit-form/budget-edit-form.component';
import { refreshView } from '../../../core/view/refresh-view';

export { latestIsoDate } from './composition-form/budget-composition-form.component';

@Component({
  selector: 'app-budget-page',
  imports: [
    RouterLink,
    ReactiveFormsModule,
    BudgetCompositionFormComponent,
    BudgetEditFormComponent,
    IconComponent,
  ],
  templateUrl: './budget-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './budget-page.component.scss',
})
export class BudgetPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly route = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly projectService = inject(ProjectService);

  private readonly auth = inject(AuthService);

  private readonly sicroCatalog = inject(SicroCompositionCatalogService);

  private readonly dialog = inject(ConfirmDialogService);

  private readonly budgetApi = inject(BudgetApiService);

  budget: Budget | null = null;

  project: Project | null = null;

  showCreateServiceForm = false;

  showAddCompositionForm = false;

  selectedService: ServiceItem | null = null;

  expandedServiceCode: string | null = null;

  compositions: CompositionCatalogItem[] = [];

  isLoading = true;

  loadError: string | null = null;

  isSavingService = false;

  serviceSaveError: string | null = null;

  /** Cálculo dos custos pelo budget-engine (calcular-orcamento). */
  isCalculatingCosts = false;

  costErrors: string[] = [];

  /** Avisos do cálculo que não o impedem (ex.: composição sem BDI). */
  costWarnings: string[] = [];

  readonly statusLabels = BUDGET_STATUS_LABELS;

  /* Edição do orçamento (dados e status). */
  showEditBudgetForm = false;

  isSavingBudget = false;

  budgetError: string | null = null;

  /** Serviço em edição no formulário de serviço; null = novo serviço. */
  editingService: ServiceItem | null = null;

  /** Serviço cuja quantidade se digita na tabela (liberada pelo ícone de editar). */
  private quantityEditKey: string | null = null;

  /* Edição de uma composição (fator e BDI), na própria linha. */
  editingComposition: CompositionItem | null = null;

  readonly compositionEditForm = new FormGroup({
    factor: new FormControl(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0.0000000001)],
    }),
    budgetBdiId: new FormControl('', { nonNullable: true }),
  });

  /** Gravação de serviço ou composição (editar, excluir). */
  isSavingContent = false;

  contentError: string | null = null;

  constructor() {
    this.compositions = this.buildCompositionOptions();

    const budgetId = this.route.snapshot.paramMap.get('id');

    if (!budgetId) {
      this.isLoading = false;

      return;
    }

    this.projectService.loadBudget(budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => {
        this.budget = budget;

        this.project = this.projectService.getById(budget.projectId);

        this.compositions = this.buildCompositionOptions();

        this.isLoading = false;

        this.loadCompositionDescriptions();

        this.calculateCosts();
      },

      error: (error: unknown) => {
        this.loadError = apiErrorMessage(error);

        this.isLoading = false;
      },
    });
  }

  serviceForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    unit: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    quantity: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0)],
    }),

    /** Grupo (UC12); '' = sem grupo. */
    groupId: new FormControl('', { nonNullable: true }),
  });

  // ==========================================================
  // GRUPOS DE SERVIÇOS (UC12) — os mesmos do PATO
  // ==========================================================

  showGroupForm = false;

  isSavingGroup = false;

  groupSaveError: string | null = null;

  groupForm = new FormGroup({
    code: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

  get serviceGroups() {
    return this.budget?.serviceGroups ?? [];
  }

  /** Serviços por grupo, na ordem dos grupos; os sem grupo por último. */
  get sections(): { group: ServiceGroup | null; services: ServiceItem[] }[] {
    const services = this.budget?.services ?? [];
    const sections: { group: ServiceGroup | null; services: ServiceItem[] }[] = this.serviceGroups.map((group) => ({
      group,
      services: services.filter((service) => service.groupId === group.id),
    }));
    const known = new Set(this.serviceGroups.map((group) => group.id));
    const loose = services.filter((service) => !service.groupId || !known.has(service.groupId));
    if (loose.length) {
      sections.push({ group: null, services: loose });
    }
    return sections.filter((section) => section.services.length || section.group);
  }

  // ---- Quantidades digitadas na tabela (quantidade pelo orçamento) ----

  /** Texto digitado por serviço (chave: id); só os alterados. */
  private quantityDrafts = new Map<string, string>();

  private quantityKey(service: ServiceItem): string {
    return service.id ?? service.code;
  }

  quantityText(service: ServiceItem): string {
    return (
      this.quantityDrafts.get(this.quantityKey(service)) ??
      formatNumber(service.quantity, 0, 4, { grouping: false })
    );
  }

  setQuantity(service: ServiceItem, text: string): void {
    this.quantityDrafts.set(this.quantityKey(service), text);
  }

  quantityInvalid(service: ServiceItem): boolean {
    const text = this.quantityDrafts.get(this.quantityKey(service));
    return text !== undefined && decimalValue(text, 4) === null;
  }

  private changedQuantities(): { service: ServiceItem; quantity: number }[] {
    return (this.budget?.services ?? []).flatMap((service) => {
      const text = this.quantityDrafts.get(this.quantityKey(service));
      const value = text === undefined ? null : decimalValue(text, 4);
      return value !== null && Number(value) !== Number(service.quantity) ? [{ service, quantity: Number(value) }] : [];
    });
  }

  get quantitiesDirty(): boolean {
    return this.changedQuantities().length > 0 || this.quantitiesInvalid;
  }

  get quantitiesInvalid(): boolean {
    return (this.budget?.services ?? []).some((service) => this.quantityInvalid(service));
  }

  discardQuantities(): void {
    this.quantityDrafts = new Map();
    this.quantityEditKey = null;
  }

  /** A caixa de quantidade só se libera depois do ícone de editar do serviço. */
  editingQuantity(service: ServiceItem): boolean {
    return this.quantityEditKey === this.quantityKey(service);
  }

  /** Grava as quantidades alteradas e recalcula o orçamento. */
  saveQuantities(): void {
    const budget = this.budget;
    const changes = this.changedQuantities();
    if (!budget || !changes.length || this.quantitiesInvalid || this.isSavingContent) {
      return;
    }
    this.runContentChange(
      forkJoin(
        changes.map(({ service, quantity }) =>
          this.projectService.updateService(budget.id, service, {
            code: service.code,
            description: service.description,
            unit: service.unit,
            quantity,
            groupId: service.groupId ?? null,
          }),
        ),
      ),
      () => this.discardQuantities(),
    );
  }

  /** Move o serviço para outro grupo (ou para "Sem grupo"). */
  moveService(service: ServiceItem, groupId: string): void {
    const budget = this.budget;
    if (!budget || (service.groupId ?? '') === groupId || this.isSavingContent) {
      return;
    }
    this.runContentChange(
      this.projectService.updateService(budget.id, service, {
        code: service.code,
        description: service.description,
        unit: service.unit,
        quantity: service.quantity,
        groupId: groupId || null,
      }),
    );
  }

  /** Soma de um valor do cálculo nas composições do serviço; '—' até calcular. */
  serviceTotal(service: ServiceItem, field: 'totalCost' | 'totalPrice'): string {
    if (!service.compositions.length) {
      return '—';
    }
    let total = 0;
    for (const composition of service.compositions) {
      const amount = Number(composition[field] ?? NaN);
      if (!Number.isFinite(amount)) {
        return '—';
      }
      total += amount;
    }
    return total.toFixed(2);
  }

  /** Preço unitário do serviço (custo + BDI): preço total ÷ quantidade. */
  serviceUnitPrice(service: ServiceItem): string {
    const total = Number(this.serviceTotal(service, 'totalPrice'));
    return Number.isFinite(total) && service.quantity ? (total / service.quantity).toFixed(2) : '—';
  }

  groupLabel(service: ServiceItem): string {
    const group = this.serviceGroups.find((item) => item.id === service.groupId);
    return group ? group.code : '—';
  }

  groupTitle(service: ServiceItem): string {
    const group = this.serviceGroups.find((item) => item.id === service.groupId);
    return group ? `${group.code} — ${group.description}` : 'Sem grupo';
  }

  openGroupForm(): void {
    if (this.quantityFromPlans) {
      return; // com a soma dos planos, grupos se incluem no Plano de trabalho
    }
    this.groupForm.reset({ code: '', description: '' });
    this.groupSaveError = null;
    this.showGroupForm = true;
  }

  createGroup(): void {
    const budget = this.budget;
    if (!budget || this.groupForm.invalid || this.isSavingGroup) {
      this.groupForm.markAllAsTouched();
      return;
    }
    this.isSavingGroup = true;
    this.groupSaveError = null;
    const value = this.groupForm.getRawValue();
    this.projectService
      .createServiceGroup(budget.id, {
        code: value.code.trim(),
        description: value.description.trim(),
        position: this.serviceGroups.length + 1,
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: () => {
          this.isSavingGroup = false;
          this.showGroupForm = false;
        },
        error: (error: unknown) => {
          this.isSavingGroup = false;
          this.groupSaveError = apiErrorMessage(error);
        },
      });
  }

  // ==========================================================
  // FONTE DAS QUANTIDADES (UC12)
  // ==========================================================

  readonly quantitySourceLabels: Record<QuantitySource, string> = {
    MANUAL: 'Digitadas no orçamento',
    WORK_PLANS: 'Soma dos planos de trabalho',
  };

  isSavingQuantitySource = false;

  get quantitySource(): QuantitySource {
    return this.budget?.quantitySource ?? 'MANUAL';
  }

  /** Quantidade do serviço = soma dos planos: não se digita no orçamento. */
  get quantityFromPlans(): boolean {
    return this.quantitySource === 'WORK_PLANS';
  }

  /**
   * "+ Composição", "Editar" e "Excluir" de serviços e composições: aqui
   * com as quantidades digitadas no orçamento; com a soma dos planos, na
   * tela do plano de trabalho.
   */
  get editsStructure(): boolean {
    return this.canEdit && !this.quantityFromPlans;
  }

  changeQuantitySource(event: Event): void {
    const select = event.target as HTMLSelectElement;
    const source = select.value as QuantitySource;
    const budget = this.budget;
    if (!budget || source === this.quantitySource) {
      return;
    }
    const message =
      source === 'WORK_PLANS'
        ? 'As quantidades dos serviços passam a ser a soma dos planos de trabalho (serviço sem plano fica com zero e fora do cálculo). Continuar?'
        : 'As quantidades voltam a ser digitadas no orçamento, a partir da última soma dos planos. Continuar?';
    this.dialog
      .confirm(message, { confirmLabel: 'Mudar a fonte', danger: false })
      .pipe(
        tap((confirmed) => {
          if (!confirmed) {
            select.value = this.quantitySource;
          }
        }),
        filter(Boolean),
        tap(() => {
          this.isSavingQuantitySource = true;
          this.contentError = null;
        }),
        switchMap(() => this.projectService.updateBudget(budget.id, { quantity_source: source })),
        switchMap(() => this.projectService.loadBudget(budget.id)),
        refreshView(this.cdr),
      )
      .subscribe({
        next: (loaded) => {
          this.isSavingQuantitySource = false;
          this.budget = loaded;
          this.calculateCosts();
        },
        error: (error: unknown) => {
          this.isSavingQuantitySource = false;
          this.contentError = apiErrorMessage(error);
          select.value = this.quantitySource;
        },
      });
  }

  get isFinalized(): boolean {
    return this.budget?.status === 'FINALIZED';
  }

  /**
   * Alterar o orçamento: não finalizado e grupo com permissão (o Revisor
   * só lê). Sem /me ainda, vale o status; o gateway confere de novo.
   */
  get canEdit(): boolean {
    const user = this.auth.user();

    return (
      !this.isFinalized &&
      (!user || this.auth.can('budget-engine/atualizar-orcamento'))
    );
  }

  /** Percentual em pt-BR (ex.: 22,45 %); '—' sem valor. */
  formatPercent(value: string | null | undefined): string {
    const text = formatNumber(value);
    return text === '—' ? text : `${text} %`;
  }

  /**
   * BDI da composição em percentual, como veio do cálculo do orçamento.
   * Sem BDI: '—'; com BDI e ainda sem cálculo: '…' (o nome fica no title).
   */
  bdiPercentText(composition: { budgetBdiId?: string | null; bdiPercent?: string | null }): string {
    if (!composition.budgetBdiId) {
      return '—';
    }
    const percent = composition.bdiPercent ?? this.bdiLink(composition.budgetBdiId)?.bdiPercent;
    return percent ? this.formatPercent(percent) : '…';
  }

  /** Opção do combo de BDI: o percentual sobre o custo direto (o nome, se não houver). */
  bdiOptionLabel(link: { name: string; bdiPercent: string | null }): string {
    return link.bdiPercent ? this.formatPercent(link.bdiPercent) : link.name;
  }

  private bdiLink(budgetBdiId: string | null | undefined) {
    return budgetBdiId ? this.budget?.bdis.find((link) => link.id === String(budgetBdiId)) : undefined;
  }

  bdiName(budgetBdiId: string | null | undefined): string {
    if (!budgetBdiId) {
      return '—';
    }

    return (
      this.budget?.bdis.find((link) => link.id === budgetBdiId)?.name ?? '—'
    );
  }

  /**
   * Composições já vinculadas aos serviços deste orçamento: sugestões sem
   * rede no formulário (a busca principal é no catálogo SICRO do
   * pricebook) e a data de referência já usada para o mesmo código.
   */
  private buildCompositionOptions(): CompositionCatalogItem[] {
    const options = new Map<string, CompositionCatalogItem>();

    for (const service of this.budget?.services ?? []) {
      for (const composition of service.compositions) {
        options.set(composition.code, composition);
      }
    }

    return Array.from(options.values());
  }

  openCreateService(): void {
    if (this.quantityFromPlans) {
      return; // com a soma dos planos, serviços se incluem no Plano de trabalho
    }
    this.serviceForm.reset({
      code: '',
      description: '',
      unit: '',
      quantity: 0,
      groupId: '',
    });

    this.serviceSaveError = null;

    this.editingService = null;

    this.toggleQuantityControl();

    this.showCreateServiceForm = true;
  }

  cancelCreateService(): void {
    this.showCreateServiceForm = false;

    this.editingService = null;
  }

  createService(): void {
    if (!this.budget || this.serviceForm.invalid || this.isSavingService) {
      this.serviceForm.markAllAsTouched();

      return;
    }

    this.isSavingService = true;

    this.serviceSaveError = null;

    const editing = this.editingService;

    const previousCode = editing?.code;

    const value = this.serviceForm.getRawValue();

    const input = { ...value, groupId: value.groupId || null };

    const request = editing
      ? this.projectService.updateService(this.budget.id, editing, input)
      : this.projectService.addServiceToBudget(this.budget.id, input);

    request.pipe(refreshView(this.cdr)).subscribe({
      next: (service) => {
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
      },
    });
  }

  private toggleQuantityControl(): void {
    const control = this.serviceForm.controls.quantity;
    // Ao editar, a quantidade se digita na própria linha do serviço.
    if (this.quantityFromPlans || this.editingService) {
      control.disable();
    } else {
      control.enable();
    }
  }

  openEditService(service: ServiceItem): void {
    this.serviceForm.reset({
      code: service.code,
      description: service.description,
      unit: service.unit,
      quantity: service.quantity,
      groupId: service.groupId ?? '',
    });

    this.serviceSaveError = null;

    this.editingService = service;

    this.quantityEditKey = this.quantityKey(service);

    this.toggleQuantityControl();

    this.showCreateServiceForm = true;
  }

  deleteService(service: ServiceItem): void {
    const budget = this.budget;

    if (!budget || this.isSavingContent) {
      return;
    }

    const compositions = service.compositions.length;

    const message =
      `Excluir o serviço ${service.code}` +
      (compositions > 0 ? ` e as suas ${compositions} composição(ões)?` : '?');

    this.dialog.confirmThen(
      message,
      () => {
        this.runContentChange(
          this.projectService.deleteService(budget.id, service),
          () => {
            if (this.expandedServiceCode === service.code) {
              this.expandedServiceCode = null;
            }
          },
        );
      },
      { view: this.cdr },
    );
  }

  openEditComposition(composition: CompositionItem): void {
    this.compositionEditForm.reset({
      factor: composition.factor,
      budgetBdiId: composition.budgetBdiId ?? '',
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
          budgetBdiId: form.budgetBdiId || null,
        },
      ),
      () => {
        this.editingComposition = null;
      },
    );
  }

  /** UC9: marca ou desmarca o FIT da composição e recalcula o orçamento. */
  toggleFit(
    service: ServiceItem,
    composition: CompositionItem,
    checked: boolean,
  ): void {
    if (!this.budget || this.isSavingContent) {
      return;
    }

    this.runContentChange(
      this.projectService.updateComposition(
        this.budget.id,
        service,
        composition,
        { fitApplies: checked },
      ),
    );
  }

  removeComposition(service: ServiceItem, composition: CompositionItem): void {
    const budget = this.budget;

    if (!budget || this.isSavingContent) {
      return;
    }

    this.dialog.confirmThen(
      `Remover a composição ${composition.code} do serviço ${service.code}?`,
      () => {
        this.runContentChange(
          this.projectService.removeComposition(
            budget.id,
            service,
            composition,
          ),
        );
      },
      { view: this.cdr },
    );
  }

  /**
   * Grava uma alteração de serviço ou composição e recalcula os
   * custos: o budget-engine não guarda custos.
   */
  private runContentChange(
    request: Observable<unknown>,
    onSuccess: () => void = () => undefined,
  ): void {
    this.isSavingContent = true;

    this.contentError = null;

    request.pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        this.isSavingContent = false;

        onSuccess();

        this.calculateCosts();
      },

      error: (error: unknown) => {
        this.contentError = apiErrorMessage(error);

        this.isSavingContent = false;
      },
    });
  }

  // ==========================================================
  // ORÇAMENTO: DADOS, STATUS E EXCLUSÃO
  // ==========================================================

  /** Transições aceitas pelo budget-engine a partir do status atual. */
  get nextStatuses(): BudgetStatus[] {
    if (
      this.auth.user() &&
      !this.auth.can('budget-engine/atualizar-orcamento')
    ) {
      return [];
    }

    switch (this.budget?.status) {
      case 'DRAFT':
        return ['ACTIVE'];
      case 'ACTIVE':
        return this.allows('budget-engine/finalizar-orcamento') ? ['DRAFT', 'FINALIZED'] : ['DRAFT'];
      case 'FINALIZED':
        // 13, passo 3: reabrir apaga as cópias da finalização.
        return this.allows('budget-engine/reabrir-orcamento') ? ['ACTIVE'] : [];
      default:
        return [];
    }
  }

  private allows(operation: string): boolean {
    return !this.auth.user() || this.auth.can(operation);
  }

  /** "Finalizado em 18/12/2026": data da finalização, para a faixa. */
  get finalizedOn(): string {
    const at = this.budget?.finalization?.finalizedAt;
    return at ? formatDate(at.slice(0, 10)) : '';
  }

  statusActionLabel(status: BudgetStatus): string {
    switch (status) {
      case 'ACTIVE':
        return this.isFinalized ? 'Reabrir orçamento' : 'Ativar orçamento';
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

    if (status === 'FINALIZED') {
      this.dialog.confirmThen(
        'Finalizar o orçamento? Os valores de insumo e as estruturas de ' +
          'composição do SICRO usados são copiados para o orçamento e o ' +
          'resultado é guardado: mudanças no SICRO deixam de afetá-lo. Para ' +
          'alterar, é preciso reabrir.',
        () => this.runFinalization(this.budgetApi.finalizeBudget(budget.id)),
        { confirmLabel: 'Finalizar', danger: false, view: this.cdr },
      );
      return;
    }

    if (this.isFinalized) {
      this.dialog.confirmThen(
        'Reabrir o orçamento? As cópias (SICRO e itens próprios) feitas na finalização e o ' +
          'resultado guardado são apagados: o orçamento volta a usar o SICRO ' +
          'atual. O que foi gravado no orçamento fica.',
        () => this.runFinalization(this.budgetApi.reopenBudget(budget.id)),
        { confirmLabel: 'Reabrir', danger: true, view: this.cdr },
      );
      return;
    }

    this.saveBudget({ status });
  }

  /** Finalizar ou reabrir, depois recarregar o orçamento e o cálculo. */
  private runFinalization(request: Observable<unknown>): void {
    const budget = this.budget;

    if (!budget) {
      return;
    }

    this.isSavingBudget = true;
    this.budgetError = null;

    request
      .pipe(
        switchMap(() => this.projectService.loadBudget(budget.id)),
        refreshView(this.cdr),
      )
      .subscribe({
        next: (loaded) => {
          this.isSavingBudget = false;
          this.budget = loaded;
          this.calculateCosts();
        },
        error: (error: unknown) => {
          this.isSavingBudget = false;
          this.budgetError = apiErrorMessage(error);
        },
      });
  }

  openEditBudget(): void {
    this.budgetError = null;

    this.showEditBudgetForm = true;
  }

  cancelEditBudget(): void {
    this.showEditBudgetForm = false;
  }

  updateBudget(changes: ApiBudgetInput): void {
    this.saveBudget(changes, () => {
      this.showEditBudgetForm = false;
    });
  }

  private saveBudget(
    changes: ApiBudgetInput,
    onSuccess: () => void = () => undefined,
  ): void {
    const budget = this.budget;

    if (!budget) {
      return;
    }

    const priceBase = this.priceBaseKey(budget);

    this.isSavingBudget = true;

    this.budgetError = null;

    this.projectService.updateBudget(budget.id, changes).pipe(refreshView(this.cdr)).subscribe({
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
      },
    });
  }

  private priceBaseKey(budget: Budget): string {
    return [
      budget.sourceFileUf,
      budget.monetaryBaseDate,
      budget.methodology,
      budget.typeSystem,
    ].join('|');
  }

  deleteBudget(): void {
    const budget = this.budget;

    if (!budget || this.isSavingBudget) {
      return;
    }

    this.dialog.confirmThen(
      'Excluir este orçamento, com todos os serviços e composições?',
      () => {
        this.isSavingBudget = true;

        this.budgetError = null;

        this.projectService.deleteBudget(budget.id).pipe(refreshView(this.cdr)).subscribe({
          next: () => {
            this.isSavingBudget = false;

            this.router.navigate(['/projetos', budget.projectId]);
          },

          error: (error: unknown) => {
            this.budgetError = apiErrorMessage(error);

            this.isSavingBudget = false;
          },
        });
      },
      { view: this.cdr },
    );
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
   * O orçamento guarda só o código de cada composição: a descrição vem do
   * catálogo SICRO (pricebook-engine), na data-base de referência dela.
   * Sem resposta do catálogo, a tela continua mostrando o código.
   */
  private loadCompositionDescriptions(): void {
    const compositions =
      this.budget?.services.flatMap((service) => service.compositions) ?? [];

    if (compositions.length === 0) {
      return;
    }

    this.sicroCatalog
      .byCodes(compositions.map((composition) => composition.code))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (items) => {
          const byCode = new Map(items.map((item) => [item.code, item]));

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
        },
      });

    this.loadOwnCompositionDescriptions(compositions);
  }

  /** UC-19: a descrição da composição própria vem do cadastro do domínio. */
  private loadOwnCompositionDescriptions(compositions: { code: string; description: string }[]): void {
    const projectId = this.budget?.projectId;

    if (
      !projectId ||
      // Composição do SICRO tem 7 dígitos; outro código pode ser própria.
      !compositions.some((composition) => !/^\d{7}$/.test(composition.code)) ||
      (this.auth.user() && !this.auth.can('budget-engine/listar-itens-proprios'))
    ) {
      return;
    }

    this.budgetApi
      .listOwnItems({ projectId, kind: 'CO' })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (response) => {
          const byCode = new Map(response.results.map((item) => [item.code, item.description]));

          for (const composition of compositions) {
            const description = byCode.get(composition.code);

            if (description) {
              composition.description = description;
            }
          }
        },
        error: () => undefined,
      });
  }

  calculateCosts(): void {
    const budget = this.budget;

    const hasCompositions = budget?.services.some(
      (service) => service.compositions.length > 0,
    );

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

    this.projectService.calculateBudget(budget).pipe(refreshView(this.cdr)).subscribe({
      next: (result) => {
        this.costErrors = result.calculated ? [] : result.issues;

        this.costWarnings = result.warnings;

        this.isCalculatingCosts = false;
      },

      error: (error: unknown) => {
        this.costErrors = [apiErrorMessage(error)];

        this.isCalculatingCosts = false;
      },
    });
  }

  /** Data-base em MM/AAAA (core/format). */
  readonly formatMonthYear = formatMonthYear;

  /** Quantidade do orçamento: precisão visual fixa de três casas decimais. */
  formatQuantity(value: string | number | null | undefined): string {
    return formatNumber(value, 3, 3);
  }

  /** Fator da composição: precisão visual fixa de dez casas decimais. */
  formatFactor(value: string | number | null | undefined): string {
    return formatNumber(value, 10, 10);
  }

  formatMoney(value: string): string {
    const normalizedValue = value.trim();

    if (normalizedValue.startsWith('R$') || normalizedValue === '—') {
      return normalizedValue;
    }

    return formatMoney(normalizedValue);
  }

  openAddComposition(service: ServiceItem): void {
    this.selectedService = service;

    this.showAddCompositionForm = true;
  }

  cancelAddComposition(): void {
    this.selectedService = null;

    this.showAddCompositionForm = false;
  }

  /** Composição gravada: fecha o formulário e recalcula os custos. */
  onCompositionAdded(): void {
    this.cancelAddComposition();

    this.calculateCosts();
  }

  toggleService(service: ServiceItem): void {
    if (this.expandedServiceCode === service.code) {
      this.expandedServiceCode = null;

      return;
    }

    this.expandedServiceCode = service.code;
  }
}
