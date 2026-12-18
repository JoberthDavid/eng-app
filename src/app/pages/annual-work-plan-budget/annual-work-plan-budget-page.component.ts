import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, forkJoin } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiAnnualPlan,
  ApiAnnualPlanMode,
  ApiAnnualPlanReport,
  ApiAnnualPlanService,
  ApiBudgetAnnualPlan,
  ApiBudgetServiceGroup,
  ApiEffortSource,
  ApiPlanReportPlan,
  ApiQuantityMode,
  ApiServicePlan,
  ApiServicePlanInput,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { formatMoney, formatNumber } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import { Budget, ServiceItem } from '../../models/budget.model';
import { ProjectService } from '../../services/project.service';
import { decimalValue } from '../budget-mobilization/budget-mobilization-page.component';
import { BudgetCompositionFormComponent } from '../budgets/budget-page/composition-form/budget-composition-form.component';

/** Medição de um serviço no plano, como está nos campos. */
export interface MeasurementDraft {
  measured: boolean;
  quantity_mode: ApiQuantityMode;
  inventory_quantity: string;
  inventory_unit: string;
  effort_source: ApiEffortSource;
  effort_level: string;
  effort_unit: string;
  direct_quantity: string;
  justification: string;
}

export interface GroupDraft {
  code: string;
  description: string;
  position: string;
}

export interface ServiceDraft {
  code: string;
  description: string;
  unit: string;
  groupId: string;
}

/** Grupo da tabela de medições (null = sem grupo). */
export interface PlanSection {
  group: ApiBudgetServiceGroup | null;
  services: ApiAnnualPlanService[];
}

const QUANTITY_PLACES = 4;
const EFFORT_PLACES = 6;

/** Número do backend → texto do campo ("294.4000" → "294,4"; 0 → ""). */
export function fieldText(value: string | null | undefined, places: number): string {
  const amount = Number(value ?? 0);
  return amount ? formatNumber(amount, 0, places, { grouping: false }) : '';
}

/** Quantidade de trabalho: inventário × esforço, ou a quantidade direta; null se inválida. */
export function workQuantity(draft: MeasurementDraft, ner: string | null): number | null {
  if (draft.quantity_mode === 'DIRECT') {
    const direct = decimalValue(draft.direct_quantity, QUANTITY_PLACES);
    return direct === null ? null : Number(direct);
  }
  const inventory = decimalValue(draft.inventory_quantity, QUANTITY_PLACES);
  const effort = draft.effort_source === 'NER' ? (ner ?? '0') : decimalValue(draft.effort_level, EFFORT_PLACES);
  if (inventory === null || effort === null) {
    return null;
  }
  return Math.round(Number(inventory) * Number(effort) * 10 ** QUANTITY_PLACES) / 10 ** QUANTITY_PLACES;
}

function emptyDraft(): MeasurementDraft {
  return {
    measured: false,
    quantity_mode: 'INVENTORY_X_EFFORT',
    inventory_quantity: '',
    inventory_unit: '',
    effort_source: 'MANUAL',
    effort_level: '',
    effort_unit: '',
    direct_quantity: '',
    justification: '',
  };
}

function toDraft(item: ApiServicePlan): MeasurementDraft {
  return {
    measured: true,
    quantity_mode: item.quantity_mode,
    inventory_quantity: fieldText(item.inventory_quantity, QUANTITY_PLACES),
    inventory_unit: item.inventory_unit,
    effort_source: item.effort_source,
    effort_level: item.effort_source === 'NER' ? '' : fieldText(item.effort_level, EFFORT_PLACES),
    effort_unit: item.effort_unit,
    direct_quantity: fieldText(item.direct_quantity, QUANTITY_PLACES),
    justification: item.justification,
  };
}

/**
 * PATO — Plano Anual de Trabalho e Orçamento (UC12). A estrutura (grupos,
 * serviços e composições) é a do orçamento: incluir ou mudar aqui ou na tela
 * do orçamento dá no mesmo, porque as duas telas gravam pelas mesmas
 * operações (ProjectService). Cada plano anual guarda só as medições dos
 * serviços (inventário × esforço, com o esforço digitado ou o NER do
 * orçamento, ou a quantidade direta); as quantidades e o relatório são
 * calculados pelo budget-engine (annual_plans).
 */
@Component({
  selector: 'app-annual-work-plan-budget-page',
  imports: [RouterLink, FormsModule, BudgetCompositionFormComponent],
  templateUrl: './annual-work-plan-budget-page.component.html',
  styleUrl: './annual-work-plan-budget-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnnualWorkPlanBudgetPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly projects = inject(ProjectService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId: string | null = this.route.snapshot.paramMap.get('budgetId');

  readonly number = formatNumber;
  readonly money = formatMoney;

  data: ApiBudgetAnnualPlan | null = null;
  budget: Budget | null = null;
  selectedPlanId: number | null = null;
  drafts = new Map<number, MeasurementDraft>();
  dirty = false;

  /** Novo plano. */
  showPlanForm = false;
  planForm = { year: '', mode: 'INDEPENDENT' as ApiAnnualPlanMode, source: '' };

  /** Configuração do plano escolhido. */
  planSettings = { start: '', end: '', mode: 'INDEPENDENT' as ApiAnnualPlanMode, source: '' };

  /** Estrutura. */
  showGroupForm = false;
  groupForm: GroupDraft = { code: '', description: '', position: '' };
  editingGroupId: number | null = null;
  groupEdit: GroupDraft = { code: '', description: '', position: '' };
  showServiceForm = false;
  serviceForm: ServiceDraft = { code: '', description: '', unit: '', groupId: '' };
  compositionService: ServiceItem | null = null;

  report: ApiAnnualPlanReport | null = null;

  loading = true;
  loadError = '';
  saving = false;
  actionError = '';
  message = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.budgetId) {
      this.loading = false;
      this.loadError = 'Orçamento não informado.';
      return;
    }
    this.loading = true;
    this.loadError = '';
    forkJoin({
      plan: this.api.getAnnualPlan(Number(this.budgetId)),
      budget: this.projects.loadBudget(this.budgetId),
    })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: ({ plan, budget }) => {
          this.loading = false;
          this.budget = budget;
          this.apply(plan);
        },
        error: (error) => {
          this.loading = false;
          this.loadError = apiErrorMessage(error);
        },
      });
  }

  // ==========================================================
  // ESTADO
  // ==========================================================

  get isFinalized(): boolean {
    return this.data?.budget_status === 'FINALIZED';
  }

  /** Orçamento finalizado ou perfil sem gravação (Revisor). */
  get readOnly(): boolean {
    return this.isFinalized || !this.auth.allows('budget-engine/gravar-medicoes-plano-anual');
  }

  get plans(): ApiAnnualPlan[] {
    return this.data?.plans ?? [];
  }

  get plan(): ApiAnnualPlan | null {
    return this.plans.find((item) => item.id === this.selectedPlanId) ?? null;
  }

  /** Plano em repetição: as medições são as do plano repetido. */
  get repeating(): boolean {
    return this.plan?.mode === 'REPEAT';
  }

  get editable(): boolean {
    return !this.readOnly && !!this.plan && !this.repeating;
  }

  get warnings() {
    return (this.data?.issues ?? []).filter((issue) => !this.plan || issue.message.includes(`PATO ${this.plan.year}`));
  }

  /** Serviços por grupo, na ordem do orçamento; "Sem grupo" no fim. */
  get sections(): PlanSection[] {
    const data = this.data;
    if (!data) {
      return [];
    }
    const sections: PlanSection[] = data.groups.map((group) => ({
      group,
      services: data.services.filter((service) => service.group_id === group.id),
    }));
    const loose = data.services.filter((service) => !service.group_id);
    if (loose.length) {
      sections.push({ group: null, services: loose });
    }
    return sections;
  }

  draft(serviceId: number): MeasurementDraft {
    let draft = this.drafts.get(serviceId);
    if (!draft) {
      draft = emptyDraft();
      this.drafts.set(serviceId, draft);
    }
    return draft;
  }

  servicePlan(serviceId: number): ApiServicePlan | undefined {
    return this.plan?.services.find((item) => item.service_id === serviceId);
  }

  /** Quantidade calculada: a do servidor, ou a prévia enquanto há alteração. */
  quantity(serviceId: number): number | null {
    const draft = this.draft(serviceId);
    if (!draft.measured) {
      return null;
    }
    const saved = this.servicePlan(serviceId);
    return this.dirty || !saved ? workQuantity(draft, this.data?.ner ?? null) : Number(saved.work_quantity);
  }

  compositionQuantity(serviceId: number, factor: string): number | null {
    const work = this.quantity(serviceId);
    return work === null ? null : Math.round(work * Number(factor) * 10 ** QUANTITY_PLACES) / 10 ** QUANTITY_PLACES;
  }

  sectionPlanned(section: PlanSection): number {
    return section.services.filter((service) => this.draft(service.id).measured).length;
  }

  /** Serviço do orçamento (cache do ProjectService) para as operações da estrutura. */
  budgetService(serviceId: number): ServiceItem | undefined {
    return this.budget?.services.find((item) => item.id === String(serviceId));
  }

  // ==========================================================
  // VALIDAÇÃO
  // ==========================================================

  invalidQuantity(text: string): boolean {
    return decimalValue(text, QUANTITY_PLACES) === null;
  }

  invalidEffort(draft: MeasurementDraft): boolean {
    return draft.effort_source === 'MANUAL' && decimalValue(draft.effort_level, EFFORT_PLACES) === null;
  }

  rowInvalid(draft: MeasurementDraft): boolean {
    if (!draft.measured) {
      return false;
    }
    return draft.quantity_mode === 'DIRECT'
      ? this.invalidQuantity(draft.direct_quantity)
      : this.invalidQuantity(draft.inventory_quantity) || this.invalidEffort(draft);
  }

  get invalid(): boolean {
    return [...this.drafts.values()].some((draft) => this.rowInvalid(draft));
  }

  yearInvalid(text: string): boolean {
    const year = Number(text.trim());
    return !/^\d{4}$/.test(text.trim()) || year < 1950 || year > 2100;
  }

  // ==========================================================
  // PLANOS
  // ==========================================================

  selectPlan(planId: number): void {
    if (planId === this.selectedPlanId) {
      return;
    }
    const go = () => {
      this.selectedPlanId = planId;
      this.report = null;
      this.resetDrafts();
    };
    if (this.dirty) {
      this.dialog.confirmThen('Descartar as medições não gravadas deste plano?', go, {
        view: this.cdr,
        confirmLabel: 'Descartar',
      });
      return;
    }
    go();
  }

  openPlanForm(): void {
    const last = Math.max(new Date().getFullYear() - 1, ...this.plans.map((item) => item.year));
    this.planForm = {
      year: String(last + 1),
      mode: 'INDEPENDENT',
      source: this.plan ? String(this.plan.id) : '',
    };
    this.showPlanForm = true;
  }

  createPlan(): void {
    const form = this.planForm;
    if (!this.budgetId || this.yearInvalid(form.year) || (form.mode === 'REPEAT' && !form.source)) {
      return;
    }
    const year = Number(form.year);
    this.run(
      this.api.createAnnualPlan(Number(this.budgetId), {
        year,
        mode: form.mode,
        source_plan_id: form.mode === 'REPEAT' ? Number(form.source) : null,
      }),
      `Plano ${year} criado.`,
      (data) => {
        this.showPlanForm = false;
        this.selectedPlanId = data.plans.find((item) => item.year === year)?.id ?? this.selectedPlanId;
      },
    );
  }

  savePlanSettings(): void {
    const plan = this.plan;
    const settings = this.planSettings;
    if (!plan || (settings.mode === 'REPEAT' && !settings.source)) {
      return;
    }
    this.run(
      this.api.updateAnnualPlan(plan.id, {
        start_date: settings.start,
        end_date: settings.end,
        mode: settings.mode,
        source_plan_id: settings.mode === 'REPEAT' ? Number(settings.source) : null,
      }),
      `Plano ${plan.year} alterado.`,
    );
  }

  deletePlan(): void {
    const plan = this.plan;
    if (!plan) {
      return;
    }
    this.dialog.confirmThen(
      `Excluir o PATO ${plan.year}? Planos que o repetem passam a ter cópia das medições.`,
      () =>
        this.run(this.api.deleteAnnualPlan(plan.id), `Plano ${plan.year} excluído.`, () => {
          this.selectedPlanId = null;
        }),
      { view: this.cdr, confirmLabel: 'Excluir' },
    );
  }

  // ==========================================================
  // MEDIÇÕES
  // ==========================================================

  touch(): void {
    this.dirty = true;
    this.message = '';
  }

  /** Grava as medições alteradas; o servidor recalcula as quantidades. */
  saveMeasurements(): void {
    const plan = this.plan;
    if (!plan || !this.editable || this.invalid || !this.dirty) {
      return;
    }
    const services: ApiServicePlanInput[] = [];
    for (const [serviceId, draft] of this.drafts) {
      const saved = plan.services.some((item) => item.service_id === serviceId && !item.inherited);
      if (!draft.measured) {
        if (saved) {
          services.push({ service_id: serviceId, remove: true });
        }
        continue;
      }
      services.push({
        service_id: serviceId,
        quantity_mode: draft.quantity_mode,
        inventory_quantity: decimalValue(draft.inventory_quantity, QUANTITY_PLACES) as string,
        inventory_unit: draft.inventory_unit.trim(),
        effort_source: draft.effort_source,
        effort_level:
          draft.effort_source === 'NER' ? '0' : (decimalValue(draft.effort_level, EFFORT_PLACES) as string),
        effort_unit: draft.effort_unit.trim(),
        direct_quantity: decimalValue(draft.direct_quantity, QUANTITY_PLACES) as string,
        justification: draft.justification.trim(),
      });
    }
    this.run(this.api.saveAnnualPlanServices(plan.id, services), `Medições do PATO ${plan.year} gravadas.`);
  }

  discard(): void {
    this.resetDrafts();
  }

  /** Grava as quantidades do plano nos serviços do orçamento. */
  applyToBudget(): void {
    const plan = this.plan;
    if (!plan || this.readOnly || this.dirty) {
      return;
    }
    this.dialog.confirmThen(
      `Gravar as quantidades do PATO ${plan.year} nos serviços do orçamento?`,
      () =>
        this.run(this.api.applyAnnualPlan(plan.id), '', (data) => {
          const applied = data.applied;
          const skipped = applied?.skipped.length ?? 0;
          this.message =
            `Orçamento atualizado com o PATO ${plan.year}: ${applied?.updated.length ?? 0} serviço(s).` +
            (skipped ? ` ${skipped} com quantidade zero ficaram como estavam.` : '');
          this.refreshBudget();
        }),
      { view: this.cdr, confirmLabel: 'Atualizar orçamento', danger: false },
    );
  }

  loadReport(): void {
    if (!this.budgetId) {
      return;
    }
    this.saving = true;
    this.actionError = '';
    this.api
      .getAnnualPlanReport(Number(this.budgetId))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (report) => {
          this.saving = false;
          this.report = report;
        },
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  get reportPlan(): ApiPlanReportPlan | null {
    return this.report?.plans.find((item) => item.plan_id === this.selectedPlanId) ?? null;
  }

  // ==========================================================
  // ESTRUTURA (a mesma do orçamento)
  // ==========================================================

  openGroupForm(): void {
    this.groupForm = { code: '', description: '', position: String((this.data?.groups.length ?? 0) + 1) };
    this.showGroupForm = true;
  }

  createGroup(): void {
    const form = this.groupForm;
    if (!this.budgetId || !form.code.trim() || !form.description.trim()) {
      return;
    }
    this.runStructure(
      this.projects.createServiceGroup(this.budgetId, {
        code: form.code.trim(),
        description: form.description.trim(),
        position: Number(form.position) || 0,
      }),
      `Grupo ${form.code.trim()} criado.`,
      () => (this.showGroupForm = false),
    );
  }

  editGroup(group: ApiBudgetServiceGroup): void {
    this.editingGroupId = group.id;
    this.groupEdit = { code: group.code, description: group.description, position: String(group.position) };
  }

  saveGroup(): void {
    const form = this.groupEdit;
    if (!this.budgetId || this.editingGroupId === null || !form.code.trim() || !form.description.trim()) {
      return;
    }
    this.runStructure(
      this.projects.updateServiceGroup(this.budgetId, String(this.editingGroupId), {
        code: form.code.trim(),
        description: form.description.trim(),
        position: Number(form.position) || 0,
      }),
      `Grupo ${form.code.trim()} alterado.`,
      () => (this.editingGroupId = null),
    );
  }

  deleteGroup(group: ApiBudgetServiceGroup): void {
    const budgetId = this.budgetId;
    if (!budgetId) {
      return;
    }
    this.dialog.confirmThen(
      `Excluir o grupo ${group.code}? Os serviços dele ficam sem grupo.`,
      () => this.runStructure(this.projects.deleteServiceGroup(budgetId, String(group.id)), `Grupo ${group.code} excluído.`),
      { view: this.cdr, confirmLabel: 'Excluir' },
    );
  }

  openServiceForm(groupId: number | null = null): void {
    this.serviceForm = { code: '', description: '', unit: '', groupId: groupId ? String(groupId) : '' };
    this.showServiceForm = true;
  }

  createService(): void {
    const form = this.serviceForm;
    if (!this.budgetId || !form.code.trim() || !form.description.trim() || !form.unit.trim()) {
      return;
    }
    this.runStructure(
      this.projects.addServiceToBudget(this.budgetId, {
        code: form.code.trim(),
        description: form.description.trim(),
        unit: form.unit.trim(),
        quantity: 0,
        groupId: form.groupId || null,
      }),
      `Serviço ${form.code.trim()} incluído no orçamento.`,
      () => (this.showServiceForm = false),
    );
  }

  moveService(service: ApiAnnualPlanService, groupId: string): void {
    const item = this.budgetService(service.id);
    if (!this.budgetId || !item) {
      return;
    }
    this.runStructure(
      this.projects.updateService(this.budgetId, item, {
        code: item.code,
        description: item.description,
        unit: item.unit,
        quantity: item.quantity,
        groupId: groupId || null,
      }),
      `Serviço ${service.code} movido.`,
    );
  }

  openAddComposition(service: ApiAnnualPlanService): void {
    this.compositionService = this.budgetService(service.id) ?? null;
  }

  onCompositionAdded(): void {
    this.compositionService = null;
    this.reloadPlan('Composição incluída no orçamento.');
  }

  // ==========================================================
  // INTERNOS
  // ==========================================================

  private run(request: Observable<ApiBudgetAnnualPlan>, message: string, after?: (data: ApiBudgetAnnualPlan) => void): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.saving = false;
        this.report = null;
        after?.(data);
        this.apply(data);
        if (message) {
          this.message = message;
        }
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  /** Mudança na estrutura do orçamento; depois relê o PATO (medições não gravadas ficam). */
  private runStructure(request: Observable<unknown>, message: string, after?: () => void): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        after?.();
        this.reloadPlan(message);
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  private reloadPlan(message: string): void {
    if (!this.budgetId) {
      return;
    }
    const keep = this.dirty ? new Map(this.drafts) : null;
    this.saving = true;
    this.api
      .getAnnualPlan(Number(this.budgetId))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (data) => {
          this.saving = false;
          this.report = null;
          this.apply(data);
          if (keep) {
            keep.forEach((draft, id) => this.drafts.set(id, draft));
            this.dirty = true;
          }
          this.message = message;
        },
        error: (error) => {
          this.saving = false;
          this.actionError = apiErrorMessage(error);
        },
      });
  }

  /** Quantidades do orçamento mudaram: atualiza o cache usado pela tela do orçamento. */
  private refreshBudget(): void {
    if (this.budgetId) {
      this.projects
        .loadBudget(this.budgetId)
        .pipe(refreshView(this.cdr))
        .subscribe({ next: (budget) => (this.budget = budget), error: () => undefined });
    }
  }

  private apply(data: ApiBudgetAnnualPlan): void {
    this.data = data;
    if (!data.plans.some((item) => item.id === this.selectedPlanId)) {
      this.selectedPlanId = data.plans.at(-1)?.id ?? null;
    }
    this.resetDrafts();
  }

  private resetDrafts(): void {
    this.drafts = new Map();
    const plan = this.plan;
    for (const item of plan?.services ?? []) {
      this.drafts.set(item.service_id, toDraft(item));
    }
    this.planSettings = {
      start: plan?.start_date ?? '',
      end: plan?.end_date ?? '',
      mode: plan?.mode ?? 'INDEPENDENT',
      source: plan?.source_plan_id ? String(plan.source_plan_id) : '',
    };
    this.dirty = false;
  }
}
