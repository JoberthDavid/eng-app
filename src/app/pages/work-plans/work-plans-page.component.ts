import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  OnInit,
  inject,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Observable, forkJoin, of } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiBudgetCalculationResponse,
  ApiBudgetServiceGroup,
  ApiBudgetWorkPlans,
  ApiEffortSource,
  ApiQuantityMode,
  ApiWorkPlanDetail,
  ApiWorkPlanMeasurement,
  ApiWorkPlanMeasurementInput,
  ApiWorkPlanMode,
  ApiWorkPlanStructureService,
  ApiWorkPlanSummary,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { formatDate, formatMoney, formatNumber, formatPercent } from '../../core/format/format';
import { refreshView } from '../../core/view/refresh-view';
import { Budget, CompositionItem, ServiceItem } from '../../models/budget.model';
import { ProjectService } from '../../services/project.service';
import {
  SicroCompositionCatalogService,
  sicroDescription,
} from '../../services/sicro-composition-catalog.service';
import { decimalValue } from '../budget-mobilization/budget-mobilization-page.component';
import { BudgetCompositionFormComponent } from '../budgets/budget-page/composition-form/budget-composition-form.component';
import { IconComponent } from '../../components/icon/icon.component';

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
  /** Justificativa de cada composição do serviço no plano (id da composição → texto). */
  composition_justifications: Record<string, string>;
}

/** Linha cuja justificativa está aberta no diálogo. */
export interface JustificationTarget {
  serviceId: number;
  compositionId: number | null;
  label: string;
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

export interface PlanDraft {
  name: string;
  start: string;
  end: string;
  mode: ApiWorkPlanMode;
  source: string;
}

/** Grupo da tabela de medições (null = sem grupo). */
export interface PlanSection {
  group: ApiBudgetServiceGroup | null;
  services: ApiWorkPlanStructureService[];
}

const QUANTITY_PLACES = 4;
const EFFORT_PLACES = 6;

/** Número do backend → texto do campo ("294.4000" → "294,4"; 0 → ""). */
export function fieldText(value: string | null | undefined, places: number): string {
  const amount = Number(value ?? 0);
  return amount ? formatNumber(amount, 0, places, { grouping: false }) : '';
}

/** Quantidade do serviço: inventário × esforço, ou a quantidade direta; null se inválida. */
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

/**
 * Justificativas das composições para gravar: todas as composições do
 * serviço (vazia retira), só com o texto aparado.
 */
export function compositionJustificationsInput(
  draft: MeasurementDraft,
  service: ApiWorkPlanStructureService | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const composition of service?.compositions ?? []) {
    result[String(composition.id)] = (draft.composition_justifications[String(composition.id)] ?? '').trim();
  }
  return result;
}

/** Ano corrente: 01/01 a 31/12. */
function yearPeriod(year: number): { start: string; end: string } {
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

/**
 * Especificação sem nenhuma quantidade digitada: o serviço fica fora do
 * plano (não é gravado; se estava gravado, é retirado). Toda linha fica
 * aberta para especificar (não há mais a caixa "Especificar").
 */
export function blankDraft(draft: MeasurementDraft): boolean {
  return (
    !draft.inventory_quantity.trim() &&
    !draft.direct_quantity.trim() &&
    !draft.effort_level.trim()
  );
}

/** Unidade do inventário (obrigatória, sem padrão). */
export function inventoryUnit(draft: { inventory_unit: string }): string {
  return draft.inventory_unit.trim();
}

/**
 * Unidade do nível de esforço: uma taxa, unidade do serviço por unidade do
 * inventário (km/km, m³/km, m²/m²...). Assim inventário × esforço dá a
 * unidade do serviço: (km) × (m³/km) = m³.
 */
export function effortUnitFor(serviceUnit: string, draft: { inventory_unit: string }): string {
  return `${serviceUnit.trim() || '?'}/${inventoryUnit(draft) || '?'}`;
}

function emptyDraft(): MeasurementDraft {
  return {
    measured: true,
    quantity_mode: 'INVENTORY_X_EFFORT',
    inventory_quantity: '',
    inventory_unit: '',
    effort_source: 'MANUAL',
    effort_level: '',
    effort_unit: '',
    direct_quantity: '',
    justification: '',
    composition_justifications: {},
  };
}

function toDraft(item: ApiWorkPlanMeasurement): MeasurementDraft {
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
    composition_justifications: { ...(item.composition_justifications ?? {}) },
  };
}

/**
 * Planos de trabalho (UC12). A estrutura (grupos, serviços e composições) é
 * a do orçamento: incluir ou mudar aqui ou na tela do orçamento dá no mesmo,
 * porque as duas telas gravam pelas mesmas operações (ProjectService). Cada
 * plano guarda as medições dos serviços (inventário × esforço, com o esforço
 * digitado ou o NER do orçamento, ou a quantidade direta) e tem cronograma
 * próprio. Com a fonte das quantidades em "soma dos planos", a quantidade de
 * cada serviço do orçamento é a soma das quantidades dos planos.
 */
@Component({
  selector: 'app-work-plans-page',
  imports: [RouterLink, FormsModule, BudgetCompositionFormComponent, IconComponent],
  templateUrl: './work-plans-page.component.html',
  styleUrl: './work-plans-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WorkPlansPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(BudgetApiService);
  private readonly projects = inject(ProjectService);
  private readonly dialog = inject(ConfirmDialogService);
  private readonly sicroCatalog = inject(SicroCompositionCatalogService);

  readonly budgetId: string | null = this.route.snapshot.paramMap.get('budgetId');

  readonly number = formatNumber;
  readonly money = formatMoney;
  readonly date = formatDate;

  /** Estrutura do orçamento e a lista de planos. */
  data: ApiBudgetWorkPlans | null = null;
  /** Plano escolhido, com as medições. */
  detail: ApiWorkPlanDetail | null = null;
  budget: Budget | null = null;
  selectedPlanId: number | null = null;
  drafts = new Map<number, MeasurementDraft>();
  dirty = false;

  /** Novo plano. */
  showPlanForm = false;
  planForm: PlanDraft = { name: '', start: '', end: '', mode: 'INDEPENDENT', source: '' };

  /** Configuração do plano escolhido. */
  planSettings: PlanDraft = { name: '', start: '', end: '', mode: 'INDEPENDENT', source: '' };
  /** Nome, datas e especificações do plano escolhido só se editam depois do ícone de editar. */
  editingPlan = false;

  /** Estrutura. */
  showGroupForm = false;
  groupForm: GroupDraft = { code: '', description: '', position: '' };
  editingGroupId: number | null = null;
  groupEdit: GroupDraft = { code: '', description: '', position: '' };
  showServiceForm = false;
  serviceForm: ServiceDraft = { code: '', description: '', unit: '', groupId: '' };
  compositionService: ServiceItem | null = null;
  /** Serviço e composição em edição (só com as quantidades somadas dos planos). */
  editingServiceId: number | null = null;
  serviceEdit = { code: '', description: '', unit: '' };
  editingCompositionId: number | null = null;
  compositionEdit = { factor: '', budgetBdiId: '' };

  /**
   * Custos unitários das composições do plano escolhido (calcular-plano-trabalho,
   * pedido ao abrir o plano). O custo unitário não depende da quantidade: o
   * total da linha acompanha a prévia das medições.
   */
  prices: ApiBudgetCalculationResponse | null = null;

  /** Descrição de cada composição do orçamento (catálogo SICRO ou item próprio). */
  descriptions = new Map<string, string>();
  justificationTarget: JustificationTarget | null = null;
  justificationText = '';
  private readonly justificationDialog = viewChild<ElementRef<HTMLDialogElement>>('justificationDialog');
  /** Unidade das composições pelo catálogo (para as gravadas no orçamento sem unidade). */
  private catalogUnits = new Map<string, string>();

  loading = true;
  loadError = '';
  saving = false;
  actionError = '';
  message = '';

  ngOnInit(): void {
    const plan = Number(this.route.snapshot.queryParamMap.get('plano'));
    this.selectedPlanId = Number.isInteger(plan) && plan > 0 ? plan : null;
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
      plans: this.api.listWorkPlans(Number(this.budgetId)),
      budget: this.projects.loadBudget(this.budgetId),
    })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: ({ plans, budget }) => {
          this.budget = budget;
          this.applyList(plans);
          this.loadDetail(() => (this.loading = false));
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
    return this.isFinalized || !this.auth.allows('budget-engine/gravar-medicoes-plano-trabalho');
  }

  /** As quantidades do orçamento são a soma dos planos. */
  get summing(): boolean {
    return this.data?.quantity_source === 'WORK_PLANS';
  }

  get plans(): ApiWorkPlanSummary[] {
    return this.data?.plans ?? [];
  }

  get plan(): ApiWorkPlanSummary | null {
    return this.plans.find((item) => item.id === this.selectedPlanId) ?? null;
  }

  /** Plano em repetição: as medições são as do plano repetido. */
  get repeating(): boolean {
    return this.detail?.plan.mode === 'REPEAT';
  }

  /**
   * "+ Composição", "Editar" e "Excluir" dos serviços e composições: aqui
   * quando as quantidades são a soma dos planos; na tela do orçamento
   * quando são digitadas lá.
   */
  get editsStructure(): boolean {
    return this.summing && !this.readOnly;
  }

  /** Unidade do esforço; na edição do serviço, já com a unidade digitada. */
  effortUnit(service: { id: number; unit: string }, draft: MeasurementDraft): string {
    const unit = this.editsStructure && this.editingServiceId === service.id ? this.serviceEdit.unit : service.unit;
    return effortUnitFor(unit, draft);
  }

  /** Número digitado (vírgula decimal) com 3 casas, para a leitura; vazio: "—". */
  fieldNumber(text: string): string {
    const value = decimalValue(text, EFFORT_PLACES);
    return value === null || !text.trim() ? '—' : this.number(value, 3, 3);
  }

  missingInventoryUnit(draft: MeasurementDraft): boolean {
    return draft.quantity_mode === 'INVENTORY_X_EFFORT' && !blankDraft(draft) && !inventoryUnit(draft);
  }

  get bdis() {
    return this.budget?.bdis ?? [];
  }

  /** Opção do combo de BDI: o percentual sobre o custo direto (o nome, se não houver). */
  bdiOptionLabel(link: { name: string; bdiPercent: string | null }): string {
    return link.bdiPercent ? formatPercent(link.bdiPercent) : link.name;
  }

  get editable(): boolean {
    return !this.readOnly && !!this.detail && !this.repeating && !this.locked;
  }

  /**
   * Quantidades digitadas no orçamento: o plano fica só para consulta (editar,
   * excluir e incluir inabilitados); só o novo plano de outro período se cria.
   */
  get locked(): boolean {
    return !this.readOnly && !!this.data && !this.summing;
  }

  get warnings() {
    return this.detail?.issues ?? [];
  }

  /** Estrutura mais recente: a do detalhe, se houver, senão a da lista. */
  private get structure(): ApiBudgetWorkPlans | ApiWorkPlanDetail | null {
    return this.detail ?? this.data;
  }

  get groups(): ApiBudgetServiceGroup[] {
    return this.structure?.groups ?? [];
  }

  get services(): ApiWorkPlanStructureService[] {
    return this.structure?.services ?? [];
  }

  get ner(): string | null {
    return this.structure?.ner ?? null;
  }

  /** Serviços por grupo, na ordem do orçamento; "Sem grupo" no fim. */
  get sections(): PlanSection[] {
    const services = this.services;
    const sections: PlanSection[] = this.groups.map((group) => ({
      group,
      services: services.filter((service) => service.group_id === group.id),
    }));
    const loose = services.filter((service) => !service.group_id);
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

  measurement(serviceId: number): ApiWorkPlanMeasurement | undefined {
    return this.detail?.plan.measurements.find((item) => item.service_id === serviceId);
  }

  /** Quantidade calculada: a do servidor, ou a prévia enquanto há alteração. */
  quantity(serviceId: number): number | null {
    const draft = this.draft(serviceId);
    if (blankDraft(draft)) {
      return null;
    }
    const saved = this.measurement(serviceId);
    return this.dirty || !saved ? workQuantity(draft, this.ner) : Number(saved.quantity);
  }

  compositionQuantity(serviceId: number, factor: string): number | null {
    const work = this.quantity(serviceId);
    return work === null ? null : Math.round(work * Number(factor) * 10 ** QUANTITY_PLACES) / 10 ** QUANTITY_PLACES;
  }

  /** "código — descrição"; sem descrição, só o código. */
  /** Unidade da composição: a gravada no orçamento; sem ela, a da composição própria do projeto. */
  compositionUnit(composition: { composition_id: string; unit?: string }): string {
    return composition.unit || this.catalogUnits.get(composition.composition_id) || '—';
  }

  /** Descrição da composição (SICRO ou própria), sem o código; vazia se não conhecida. */
  compositionDescription(code: string): string {
    const description = this.descriptions.get(code);
    return description && description !== code ? description : '';
  }

  /** Justificativa da composição no rascunho do plano. */
  compositionJustification(draft: MeasurementDraft, compositionId: number): string {
    return (draft.composition_justifications[String(compositionId)] ?? '').trim();
  }

  /** Abre o diálogo da justificativa do serviço (ou de uma composição dele). */
  openJustification(
    service: ApiWorkPlanStructureService,
    composition?: { id: number; composition_id: string },
  ): void {
    const draft = this.draft(service.id);
    this.justificationTarget = {
      serviceId: service.id,
      compositionId: composition?.id ?? null,
      label: composition
        ? `Composição ${this.compositionLabel(composition.composition_id)} do serviço ${service.code}`
        : `Serviço ${service.code} — ${service.description}`,
    };
    this.justificationText = composition
      ? (draft.composition_justifications[String(composition.id)] ?? '')
      : draft.justification;
    const dialog = this.justificationDialog()?.nativeElement;
    if (dialog && !dialog.open) {
      dialog.showModal?.();
    }
    this.cdr.markForCheck();
  }

  /** Passa o texto do diálogo para o rascunho (grava com as especificações). */
  applyJustification(): void {
    const target = this.justificationTarget;
    if (target && this.editable) {
      const draft = this.draft(target.serviceId);
      const text = this.justificationText.trim();
      const current = target.compositionId === null
        ? draft.justification.trim()
        : this.compositionJustification(draft, target.compositionId);
      if (text !== current) {
        if (target.compositionId === null) {
          draft.justification = text;
        } else {
          draft.composition_justifications = { ...draft.composition_justifications, [String(target.compositionId)]: text };
        }
        this.touch();
      }
    }
    this.closeJustification();
  }

  closeJustification(event?: Event): void {
    event?.preventDefault();
    this.justificationTarget = null;
    const dialog = this.justificationDialog()?.nativeElement;
    if (dialog?.open) {
      dialog.close();
    }
    this.cdr.markForCheck();
  }

  compositionLabel(code: string): string {
    const description = this.descriptions.get(code);
    return description && description !== code ? `${code} — ${description}` : code;
  }

  /** Custo unitário (sem BDI) da composição no cálculo do plano. */
  compositionUnitCost(serviceId: number, index: number, code: string): number | null {
    const calculated = this.prices?.budget?.services.find((item) => item.id === String(serviceId));
    if (!calculated) {
      return null;
    }
    const byPosition = calculated.compositions[index];
    const item =
      byPosition?.composition_id === code
        ? byPosition
        : calculated.compositions.find((composition) => composition.composition_id === code);
    return item ? Number(item.unit_cost) : null;
  }

  /** Total da linha: quantidade da composição no plano × custo unitário. */
  compositionTotal(serviceId: number, index: number, composition: { composition_id: string; factor: string }): number | null {
    const unit = this.compositionUnitCost(serviceId, index, composition.composition_id);
    const quantity = this.compositionQuantity(serviceId, composition.factor);
    return unit === null || quantity === null ? null : Math.round(unit * quantity * 100) / 100;
  }

  /** Custo unitário do serviço: Σ fator × custo unitário das composições. */
  serviceUnitCost(service: ApiWorkPlanStructureService): number | null {
    return this.sumCompositions(service, (composition, index) => {
      const unit = this.compositionUnitCost(service.id, index, composition.composition_id);
      return unit === null ? null : unit * Number(composition.factor);
    });
  }

  /** Total do serviço: soma dos totais das composições. */
  serviceTotal(service: ApiWorkPlanStructureService): number | null {
    return this.sumCompositions(service, (composition, index) => this.compositionTotal(service.id, index, composition));
  }

  private sumCompositions(
    service: ApiWorkPlanStructureService,
    value: (composition: ApiWorkPlanStructureService['compositions'][number], index: number) => number | null,
  ): number | null {
    if (!service.compositions.length) {
      return null;
    }
    let total = 0;
    for (const [index, composition] of service.compositions.entries()) {
      const amount = value(composition, index);
      if (amount === null) {
        return null;
      }
      total += amount;
    }
    return Math.round(total * 100) / 100;
  }

  /** A linha tem quantidade digitada (entra no plano). */
  sectionRowSpecified(draft: MeasurementDraft): boolean {
    return !blankDraft(draft);
  }

  sectionPlanned(section: PlanSection): number {
    return section.services.filter((service) => !blankDraft(this.draft(service.id))).length;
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
    if (blankDraft(draft)) {
      return false;
    }
    return draft.quantity_mode === 'DIRECT'
      ? this.invalidQuantity(draft.direct_quantity)
      : this.invalidQuantity(draft.inventory_quantity) || this.invalidEffort(draft) || this.missingInventoryUnit(draft);
  }

  get invalid(): boolean {
    return [...this.drafts.values()].some((draft) => this.rowInvalid(draft));
  }

  /** Nome e período obrigatórios; o fim não antes do início. */
  planInvalid(form: PlanDraft): boolean {
    return (
      !form.name.trim() ||
      !form.start ||
      !form.end ||
      form.end < form.start ||
      (form.mode === 'REPEAT' && !form.source)
    );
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
      this.syncQuery();
      this.loadDetail();
    };
    if (this.dirty) {
      this.dialog.confirmThen('Descartar as especificações não gravadas deste plano?', go, {
        view: this.cdr,
        confirmLabel: 'Descartar',
      });
      return;
    }
    go();
  }

  openPlanForm(): void {
    const years = this.plans.map((item) => Number(item.end_date.slice(0, 4)));
    const year = years.length ? Math.max(...years) + 1 : new Date().getFullYear();
    const period = yearPeriod(year);
    this.planForm = {
      name: String(year),
      start: period.start,
      end: period.end,
      mode: 'INDEPENDENT',
      source: this.plan ? String(this.plan.id) : '',
    };
    this.showPlanForm = true;
  }

  createPlan(): void {
    const form = this.planForm;
    if (!this.budgetId || this.planInvalid(form)) {
      return;
    }
    const name = form.name.trim();
    this.runDetail(
      this.api.createWorkPlan(Number(this.budgetId), {
        name,
        start_date: form.start,
        end_date: form.end,
        mode: form.mode,
        source_plan_id: form.mode === 'REPEAT' ? Number(form.source) : null,
      }),
      `Plano ${name} criado.`,
      () => (this.showPlanForm = false),
    );
  }

  startEditPlan(): void {
    if (this.plan && !this.readOnly) {
      this.editingPlan = true;
    }
  }

  /** Desfaz o que foi digitado no plano escolhido e sai da edição. */
  cancelEditPlan(): void {
    const plan = this.detail?.plan;
    this.planSettings = {
      name: plan?.name ?? '',
      start: plan?.start_date ?? '',
      end: plan?.end_date ?? '',
      mode: plan?.mode ?? 'INDEPENDENT',
      source: plan?.source_plan_id ? String(plan.source_plan_id) : '',
    };
    this.editingPlan = false;
  }

  savePlanSettings(): void {
    const plan = this.plan;
    const settings = this.planSettings;
    if (!plan || this.planInvalid(settings)) {
      return;
    }
    this.runDetail(
      this.api.updateWorkPlan(plan.id, {
        name: settings.name.trim(),
        start_date: settings.start,
        end_date: settings.end,
        mode: settings.mode,
        source_plan_id: settings.mode === 'REPEAT' ? Number(settings.source) : null,
      }),
      `Plano ${settings.name.trim()} alterado.`,
    );
  }

  deletePlan(): void {
    const plan = this.plan;
    if (!plan) {
      return;
    }
    this.dialog.confirmThen(
      `Excluir o plano ${plan.name}? Planos que o repetem passam a ter cópia das especificações.`,
      () => {
        this.saving = true;
        this.actionError = '';
        this.message = '';
        this.api
          .deleteWorkPlan(plan.id)
          .pipe(refreshView(this.cdr))
          .subscribe({
            next: (data) => {
              this.saving = false;
              this.selectedPlanId = null;
              this.applyList(data);
              this.loadDetail();
              this.message = `Plano ${plan.name} excluído.`;
              this.afterBudgetChange(data.budget_quantities_changed);
            },
            error: (error) => {
              this.saving = false;
              this.actionError = apiErrorMessage(error);
            },
          });
      },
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

  fitApplies(composition: ApiWorkPlanStructureService['compositions'][number]): boolean {
    return composition.fit_applies === true;
  }

  /** FIT é configuração da composição no orçamento, compartilhada por todos os planos. */
  setFitApplies(
    service: ApiWorkPlanStructureService,
    composition: ApiWorkPlanStructureService['compositions'][number],
    applies: boolean,
  ): void {
    const item = this.budgetService(service.id);
    const budgetComposition = this.budgetComposition(service.id, composition.id);
    if (!this.budgetId || !item || !budgetComposition || this.readOnly || this.saving) {
      return;
    }
    this.runStructure(
      this.projects.updateComposition(this.budgetId, item, budgetComposition, { fitApplies: applies }),
      `FIT da composição ${composition.composition_id} atualizado no orçamento.`,
    );
  }

  /** Grava as especificações próprias do plano. */
  saveMeasurements(): void {
    const detail = this.detail;
    if (!detail || !this.editable || !this.dirty || this.invalid) {
      return;
    }
    const services: ApiWorkPlanMeasurementInput[] = [];
    if (this.dirty) {
      for (const [serviceId, draft] of this.drafts) {
        const saved = detail.plan.measurements.some((item) => item.service_id === serviceId && !item.inherited);
        if (blankDraft(draft)) {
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
          effort_unit:
            draft.quantity_mode === 'INVENTORY_X_EFFORT'
              ? effortUnitFor(this.services.find((item) => item.id === serviceId)?.unit ?? '', draft)
              : draft.effort_unit.trim(),
          direct_quantity: decimalValue(draft.direct_quantity, QUANTITY_PLACES) as string,
          justification: draft.justification.trim(),
          composition_justifications: compositionJustificationsInput(draft, this.services.find((item) => item.id === serviceId)),
        });
      }
    }
    this.runDetail(
      this.api.saveWorkPlanMeasurements(detail.plan.id, services),
      `Especificações do plano ${detail.plan.name} gravadas.`,
    );
  }

  discard(): void {
    this.resetDrafts();
  }

  // ==========================================================
  // ESTRUTURA (a mesma do orçamento)
  // ==========================================================

  openGroupForm(): void {
    this.groupForm = { code: '', description: '', position: String(this.groups.length + 1) };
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
      `Grupo ${form.code.trim()} criado no orçamento.`,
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

  moveService(service: ApiWorkPlanStructureService, groupId: string): void {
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

  openAddComposition(service: ApiWorkPlanStructureService): void {
    this.compositionService = this.budgetService(service.id) ?? null;
  }

  editService(service: ApiWorkPlanStructureService): void {
    this.editingServiceId = service.id;
    this.serviceEdit = { code: service.code, description: service.description, unit: service.unit };
  }

  saveService(service: ApiWorkPlanStructureService): void {
    const item = this.budgetService(service.id);
    const form = this.serviceEdit;
    if (!this.budgetId || !item || !form.code.trim() || !form.description.trim() || !form.unit.trim()) {
      return;
    }
    this.runStructure(
      this.projects.updateService(this.budgetId, item, {
        code: form.code.trim(),
        description: form.description.trim(),
        unit: form.unit.trim(),
        quantity: item.quantity,
        groupId: item.groupId ?? null,
      }),
      `Serviço ${form.code.trim()} alterado.`,
      () => (this.editingServiceId = null),
    );
  }

  deleteService(service: ApiWorkPlanStructureService): void {
    const item = this.budgetService(service.id);
    const budgetId = this.budgetId;
    if (!budgetId || !item) {
      return;
    }
    const count = service.compositions.length;
    this.dialog.confirmThen(
      `Excluir o serviço ${service.code}` +
        (count > 0 ? ` e as suas ${count} composição(ões)?` : '?') +
        ' As especificações dele nos planos também saem.',
      () => this.runStructure(this.projects.deleteService(budgetId, item), `Serviço ${service.code} excluído.`),
      { view: this.cdr, confirmLabel: 'Excluir' },
    );
  }

  /** Composição do orçamento (cache do ProjectService). */
  budgetComposition(serviceId: number, compositionId: number): CompositionItem | undefined {
    return this.budgetService(serviceId)?.compositions.find((item) => item.id === String(compositionId));
  }

  editComposition(service: ApiWorkPlanStructureService, compositionId: number): void {
    const composition = this.budgetComposition(service.id, compositionId);
    if (!composition) {
      return;
    }
    this.editingCompositionId = compositionId;
    this.compositionEdit = { factor: String(composition.factor), budgetBdiId: composition.budgetBdiId ?? '' };
  }

  saveComposition(service: ApiWorkPlanStructureService): void {
    const item = this.budgetService(service.id);
    const composition =
      this.editingCompositionId === null ? undefined : this.budgetComposition(service.id, this.editingCompositionId);
    const factor = decimalValue(this.compositionEdit.factor, 6);
    if (!this.budgetId || !item || !composition || factor === null) {
      this.actionError = 'Informe um fator válido.';
      return;
    }
    this.runStructure(
      this.projects.updateComposition(this.budgetId, item, composition, {
        factor: Number(factor),
        budgetBdiId: this.compositionEdit.budgetBdiId || null,
      }),
      `Composição ${composition.code} alterada.`,
      () => (this.editingCompositionId = null),
    );
  }

  removeComposition(service: ApiWorkPlanStructureService, compositionId: number): void {
    const item = this.budgetService(service.id);
    const composition = this.budgetComposition(service.id, compositionId);
    const budgetId = this.budgetId;
    if (!budgetId || !item || !composition) {
      return;
    }
    this.dialog.confirmThen(
      `Remover a composição ${composition.code} do serviço ${service.code}?`,
      () =>
        this.runStructure(
          this.projects.removeComposition(budgetId, item, composition),
          `Composição ${composition.code} removida.`,
        ),
      { view: this.cdr, confirmLabel: 'Remover' },
    );
  }

  onCompositionAdded(): void {
    this.compositionService = null;
    this.reload('Composição incluída no orçamento.');
  }

  // ==========================================================
  // INTERNOS
  // ==========================================================

  /** Operação que responde o plano: aplica e relê a lista (resumo dos planos). */
  private runDetail(request: Observable<ApiWorkPlanDetail>, message: string, after?: () => void): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: (detail) => {
        after?.();
        this.selectedPlanId = detail.plan.id;
        this.syncQuery();
        this.applyDetail(detail);
        this.afterBudgetChange(detail.budget_quantities_changed);
        this.reload(message, true);
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  /** Mudança na estrutura do orçamento; depois relê os planos (medições não gravadas ficam). */
  private runStructure(request: Observable<unknown>, message: string, after?: () => void): void {
    this.saving = true;
    this.actionError = '';
    this.message = '';
    request.pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        after?.();
        this.reload(message);
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }

  /** Relê a lista e o plano escolhido; `keepDetail` não relê o plano já aplicado. */
  private reload(message: string, keepDetail = false): void {
    if (!this.budgetId) {
      return;
    }
    const keep = this.dirty ? new Map(this.drafts) : null;
    this.saving = true;
    const planId = this.selectedPlanId;
    forkJoin({
      list: this.api.listWorkPlans(Number(this.budgetId)),
      detail: planId && !keepDetail ? this.api.getWorkPlan(planId) : of(null),
    })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: ({ list, detail }) => {
          this.saving = false;
          this.applyList(list);
          if (detail) {
            this.applyDetail(detail);
          }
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

  private loadDetail(done?: () => void): void {
    const planId = this.selectedPlanId;
    if (!planId) {
      this.detail = null;
      this.resetDrafts();
      done?.();
      return;
    }
    this.api
      .getWorkPlan(planId)
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (detail) => {
          this.applyDetail(detail);
          done?.();
        },
        error: (error) => {
          this.actionError = apiErrorMessage(error);
          done?.();
        },
      });
  }

  /** Quantidades do orçamento mudaram: atualiza o cache usado pela tela do orçamento. */
  private afterBudgetChange(changed: number[] | undefined): void {
    if (!changed?.length || !this.budgetId) {
      return;
    }
    this.projects
      .loadBudget(this.budgetId)
      .pipe(refreshView(this.cdr))
      .subscribe({ next: (budget) => (this.budget = budget), error: () => undefined });
  }

  private syncQuery(): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { plano: this.selectedPlanId },
      replaceUrl: true,
    });
  }

  private applyList(data: ApiBudgetWorkPlans): void {
    this.data = data;
    this.loadDescriptions(data.services);
    if (!data.plans.some((item) => item.id === this.selectedPlanId)) {
      this.selectedPlanId = data.plans.at(-1)?.id ?? null;
    }
  }

  private applyDetail(detail: ApiWorkPlanDetail): void {
    this.detail = detail;
    this.resetDrafts();
    this.loadPrices(detail);
  }

  /** Preços unitários do plano; sem permissão de calcular ou sem medições, a coluna fica com "—". */
  private loadPrices(detail: ApiWorkPlanDetail): void {
    this.prices = null;
    const planId = detail.plan.id;
    if (!detail.plan.measurements.length || !this.auth.allows('budget-engine/calcular-plano-trabalho')) {
      return;
    }
    this.api
      .calculateWorkPlan(planId)
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (calculation) => {
          if (this.detail?.plan.id === planId) {
            this.prices = calculation;
          }
        },
        error: () => undefined,
      });
  }

  /**
   * O orçamento guarda só o código da composição: a descrição vem do
   * catálogo SICRO, na data-base de referência, ou do cadastro de itens
   * próprios do projeto (código que não é de 7 dígitos).
   */
  private loadDescriptions(services: ApiWorkPlanStructureService[]): void {
    const compositions = services
      .flatMap((service) => service.compositions)
      .filter((composition) => !this.descriptions.has(composition.composition_id));
    if (!compositions.length) {
      return;
    }
    const sicro = compositions.filter((composition) => /^\d{7}$/.test(composition.composition_id));
    if (sicro.length && this.auth.allows('pricebook-engine/buscar-itens')) {
      this.sicroCatalog
        .byCodes(sicro.map((composition) => composition.composition_id))
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (items) => {
            const byCode = new Map(items.map((item) => [item.code, item]));
            for (const composition of sicro) {
              const item = byCode.get(composition.composition_id);
              const description = item ? sicroDescription(item, composition.reference_base_date) : '';
              if (description) {
                this.descriptions.set(composition.composition_id, description);
              }
            }
          },
          error: () => undefined,
        });
    }
    const projectId = this.budget?.projectId;
    if (
      projectId &&
      compositions.length > sicro.length &&
      this.auth.allows('budget-engine/listar-itens-proprios')
    ) {
      this.api
        .listOwnItems({ projectId, kind: 'CO' })
        .pipe(refreshView(this.cdr))
        .subscribe({
          next: (response) => {
            for (const item of response.results) {
              this.descriptions.set(item.code, item.description);
              if (item.unit) {
                this.catalogUnits.set(item.code, item.unit);
              }
            }
          },
          error: () => undefined,
        });
    }
  }

  private resetDrafts(): void {
    this.drafts = new Map();
    const plan = this.detail?.plan;
    for (const item of plan?.measurements ?? []) {
      this.drafts.set(item.service_id, toDraft(item));
    }
    this.planSettings = {
      name: plan?.name ?? '',
      start: plan?.start_date ?? '',
      end: plan?.end_date ?? '',
      mode: plan?.mode ?? 'INDEPENDENT',
      source: plan?.source_plan_id ? String(plan.source_plan_id) : '',
    };
    this.editingPlan = false;
    this.dirty = false;
  }
}
