import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { formatDate, formatMonthYear, formatNumber, normalizeDecimal } from '../../core/format/format';
import {
  ApiOwnItem,
  ApiCompositionStructure,
  ApiCompositionStructureSummary,
  ApiRemovedStructureItem,
  ApiStructureGroup,
  ApiStructureItemStatus,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../core/view/refresh-view';
import { ProjectService } from '../../services/project.service';

export const STRUCTURE_GROUP_LABELS: Record<ApiStructureGroup, string> = {
  EQ: 'Equipamento',
  MO: 'Mão de obra',
  MA: 'Material',
  AX: 'Atividade auxiliar',
  TF: 'Tempo fixo',
  LN: 'Transporte (LN)',
  RP: 'Transporte (RP)',
  PV: 'Transporte (PV)',
  FO: 'Transporte (FO)',
};

export const STRUCTURE_GROUPS = Object.keys(STRUCTURE_GROUP_LABELS) as ApiStructureGroup[];

/** Grupos de transporte: o item leva o código do material transportado. */
export const TRANSPORT_GROUPS: readonly ApiStructureGroup[] = ['LN', 'RP', 'PV', 'FO'];

export function isTransportGroup(group: ApiStructureGroup): boolean {
  return TRANSPORT_GROUPS.includes(group);
}

/**
 * Grupo da linha depois de digitar o código: o do padrão do SICRO, mas uma
 * composição (7 dígitos) numa linha de tempo fixo ou de transporte continua
 * nesse grupo (o transporte e o tempo fixo também são composições).
 */
export function groupAfterCode(current: ApiStructureGroup, code: string): ApiStructureGroup {
  const group = sicroGroupOf(code);
  if (group === 'AX' && (current === 'TF' || isTransportGroup(current))) {
    return current;
  }
  return group ?? current;
}

/**
 * Grupo pelo padrão do código do SICRO: composição (7 dígitos) é
 * auxiliar; E0000 equipamento; P0000 mão de obra; M0000 material.
 * Null quando o código não diz o grupo.
 */
export function sicroGroupOf(code: string): ApiStructureGroup | null {
  const value = code.trim().toUpperCase();
  if (/^\d{7}$/.test(value)) {
    return 'AX';
  }
  const prefix: Record<string, ApiStructureGroup> = { E: 'EQ', P: 'MO', M: 'MA' };
  return /^[EPM]\d{4}$/.test(value) ? prefix[value[0]] : null;
}

/** Linha da estrutura em edição. */
export interface DraftItem {
  key: number;
  input_group: ApiStructureGroup;
  code: string;
  description: string;
  unit: string;
  quantity: string;
  input_use: string;
  /** Transporte: item transportado. */
  proprietary_item: string;
  /** Do SICRO; null quando o item foi incluído no orçamento. */
  sicroQuantity: string | null;
  sicroInputUse: string | null;
  /** Item novo, ainda não gravado: código e grupo editáveis. */
  isNew: boolean;
}

/** Composição usada no orçamento, para copiar. */
export interface BudgetCompositionOption {
  value: string;
  code: string;
  referenceBaseDate: string;
  label: string;
}

/**
 * Estruturas de composição do orçamento (13, passo 2;
 * orcamentos/:budgetId/estruturas-composicao). O orçamento copia a
 * composição do SICRO e muda produção, FIC e itens. A cópia vale para o
 * orçamento inteiro, na data-base de referência dela: uma auxiliar alterada
 * muda todas as composições que a usam.
 */
@Component({
  selector: 'app-budget-composition-structures-page',
  imports: [FormsModule, RouterLink],
  templateUrl: './budget-composition-structures-page.component.html',
  styleUrl: './budget-composition-structures-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetCompositionStructuresPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(BudgetApiService);
  private readonly projectService = inject(ProjectService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId = this.route.snapshot.paramMap.get('budgetId') ?? '';

  readonly groupLabels = STRUCTURE_GROUP_LABELS;
  readonly groups = STRUCTURE_GROUPS;
  readonly isTransport = isTransportGroup;
  readonly formatDate = formatDate;
  readonly formatMonthYear = formatMonthYear;

  readonly structures = signal<ApiCompositionStructureSummary[]>([]);
  readonly finalized = signal(false);
  /** 13, passo 3: cópias do SICRO feitas na finalização (não listadas). */
  finalizationCopies = 0;
  readonly options = signal<BudgetCompositionOption[]>([]);
  /** UC-19: itens próprios ativos do domínio do projeto (sugestões do código). */
  readonly ownItems = signal<ApiOwnItem[]>([]);
  /** Composições do orçamento que ainda não têm estrutura própria. */
  readonly availableOptions = computed(() => {
    const copied = new Set(this.structures().map((item) => `${item.code}|${item.reference_base_date}`));
    return this.options().filter((option) => !copied.has(option.value));
  });

  loading = true;
  saving = false;
  error = '';
  message = '';

  /** Copiar: composição do orçamento, ou código e data-base informados. */
  selectedOption = '';
  otherCode = '';
  otherBaseDate = '';

  /** Estrutura aberta. */
  current: ApiCompositionStructure | null = null;
  production = '';
  fic = '';
  justification = '';
  items: DraftItem[] = [];
  removed: ApiRemovedStructureItem[] = [];
  private nextKey = 1;

  get canEdit(): boolean {
    return (
      !this.finalized() && (!this.auth.user() || this.auth.can('budget-engine/gravar-estrutura-composicao'))
    );
  }

  get canCopy(): boolean {
    return !this.saving && (!!this.selectedOption || (!!this.otherCode.trim() && !!this.otherBaseDate));
  }

  ngOnInit(): void {
    this.projectService.loadBudget(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => {
        this.options.set(compositionOptions(budget.services));
        this.loadOwnItems(budget.projectId);
      },
      error: () => undefined,
    });
    this.loadList();
    const opened = Number(this.route.snapshot.queryParamMap?.get('estrutura'));
    if (opened) {
      this.open(opened);
    }
  }

  private loadOwnItems(projectId: string): void {
    if (!projectId || (this.auth.user() && !this.auth.can('budget-engine/listar-itens-proprios'))) {
      return;
    }
    this.api.listOwnItems({ projectId, active: true }).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => this.ownItems.set(response.results),
      error: () => undefined,
    });
  }

  /** Código de item próprio digitado: grupo, descrição e unidade dele. */
  codeChanged(item: DraftItem, code: string): void {
    item.code = code;
    item.input_group = groupAfterCode(item.input_group, code);
    const own = this.ownItems().find((entry) => entry.code === code.trim().toUpperCase());
    if (own) {
      item.code = own.code;
      item.input_group = own.kind === 'CO' ? 'AX' : own.kind;
      item.description = own.description;
      item.unit = own.unit;
    }
  }

  isOwn(code: string): boolean {
    return this.ownItems().some((entry) => entry.code === code);
  }

  loadList(): void {
    this.api.listCompositionStructures(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => {
        this.structures.set(response.results);
        this.finalized.set(response.budget_status === 'FINALIZED');
        this.finalizationCopies = response.finalization_copies ?? 0;
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  copy(): void {
    if (!this.canCopy) {
      return;
    }
    const option = this.options().find((item) => item.value === this.selectedOption);
    const code = option?.code ?? this.otherCode.trim();
    const base = option?.referenceBaseDate ?? this.otherBaseDate;
    this.run(this.api.copyCompositionStructure(this.budgetId, code, base), (structure) => {
      this.selectedOption = this.otherCode = this.otherBaseDate = '';
      this.show(structure);
      this.loadList();
      this.message = `${structure.code} copiada do SICRO: altere os itens e grave.`;
    });
  }

  open(structureId: number): void {
    this.run(this.api.getCompositionStructure(structureId), (structure) => this.show(structure));
  }

  close(): void {
    this.current = null;
  }

  addItem(): void {
    this.items = [
      ...this.items,
      {
        key: this.nextKey++,
        input_group: 'MA',
        code: '',
        description: '',
        unit: '',
        quantity: '',
        input_use: '',
        proprietary_item: '',
        sicroQuantity: null,
        sicroInputUse: null,
        isNew: true,
      },
    ];
  }

  removeItem(item: DraftItem): void {
    this.items = this.items.filter((row) => row.key !== item.key);
  }

  restore(item: ApiRemovedStructureItem): void {
    this.items = [
      ...this.items,
      {
        key: this.nextKey++,
        input_group: item.input_group,
        code: item.code,
        description: item.description,
        unit: item.unit,
        quantity: editableDecimal(item.sicro_quantity),
        input_use: '',
        proprietary_item: '',
        sicroQuantity: item.sicro_quantity,
        sicroInputUse: null,
        isNew: false,
      },
    ];
    this.removed = this.removed.filter((row) => row !== item);
  }

  /** Situação da linha em relação ao SICRO, com o que está digitado. */
  status(item: DraftItem): ApiStructureItemStatus {
    if (item.sicroQuantity === null) {
      return 'ADDED';
    }
    const sameQuantity = sameNumber(item.quantity, item.sicroQuantity);
    const sameUse = item.input_group !== 'EQ' || sameNumber(item.input_use, item.sicroInputUse ?? '');
    return sameQuantity && sameUse ? 'UNCHANGED' : 'CHANGED';
  }

  statusLabel(item: DraftItem): string {
    return { UNCHANGED: 'SICRO', CHANGED: 'Alterado', ADDED: 'Incluído' }[this.status(item)];
  }

  /** Valor digitado ("0,5") no formato da API ("0.5"). */
  plain(value: string): string {
    return normalizeDecimal(value);
  }

  formatQuantity(value: string | null): string {
    return value === null ? '—' : formatNumber(value, 0, 7);
  }

  get invalidReason(): string {
    if (!(Number(normalizeDecimal(this.production)) > 0)) {
      return 'A produção precisa ser maior que zero.';
    }
    for (const item of this.items) {
      if (!item.code.trim()) {
        return 'Informe o código de todos os itens.';
      }
      if (item.quantity === '' || Number.isNaN(Number(normalizeDecimal(item.quantity)))) {
        return `Informe a quantidade de ${item.code}.`;
      }
      if (item.input_group === 'EQ') {
        const use = Number(normalizeDecimal(item.input_use));
        if (item.input_use === '' || Number.isNaN(use) || use < 0 || use > 1) {
          return `Equipamento ${item.code}: utilização produtiva de 0 a 1.`;
        }
      }
      if (isTransportGroup(item.input_group) && !item.proprietary_item.trim()) {
        return `Transporte ${item.code}: informe o item transportado.`;
      }
    }
    return '';
  }

  save(): void {
    const current = this.current;
    if (!current || this.invalidReason) {
      return;
    }
    this.run(
      this.api.saveCompositionStructure(current.id, {
        production: normalizeDecimal(this.production),
        fic: normalizeDecimal(this.fic || '0'),
        justification: this.justification,
        items: this.items.map((item) => ({
          input_group: item.input_group,
          code: item.code.trim(),
          description: item.description.trim(),
          unit: item.unit.trim(),
          quantity: normalizeDecimal(item.quantity),
          input_use: item.input_group === 'EQ' ? normalizeDecimal(item.input_use) : null,
          proprietary_item: isTransportGroup(item.input_group) ? item.proprietary_item.trim().toUpperCase() : '',
        })),
      }),
      (structure) => {
        this.show(structure);
        this.loadList();
        this.message = `Estrutura de ${structure.code} gravada: vale em todo o orçamento.`;
      },
    );
  }

  backToSicro(structure: { id: number; code: string }): void {
    this.dialog
      .confirm(`${structure.code} volta à estrutura do SICRO em todo o orçamento?`, {
        danger: true,
        confirmLabel: 'Voltar ao SICRO',
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          return this.api.deleteCompositionStructure(structure.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          if (this.current?.id === structure.id) {
            this.current = null;
          }
          this.structures.update((list) => list.filter((row) => row.id !== structure.id));
          this.message = `${structure.code} voltou à estrutura do SICRO.`;
        },
        error: (error) => {
          this.saving = false;
          this.error = apiErrorMessage(error);
        },
      });
  }

  private show(structure: ApiCompositionStructure): void {
    this.current = structure;
    this.production = editableDecimal(structure.production);
    this.fic = editableDecimal(structure.fic);
    this.justification = structure.justification;
    this.removed = [...structure.removed];
    this.items = structure.items.map((item) => ({
      key: this.nextKey++,
      input_group: item.input_group,
      code: item.code,
      description: item.description,
      unit: item.unit,
      quantity: editableDecimal(item.quantity),
      input_use: editableDecimal(item.input_use),
      proprietary_item: item.proprietary_item ?? '',
      sicroQuantity: item.sicro_quantity,
      sicroInputUse: item.sicro_input_use,
      isNew: false,
    }));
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

/** Decimal da API para o campo: sem zeros à direita e com vírgula ("2.5000" → "2,5"). */
export function editableDecimal(value: string | null | undefined): string {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const fixed = /e/i.test(value) ? Number(value).toFixed(7) : value;
  const trimmed = fixed.includes('.') ? fixed.replace(/0+$/, '').replace(/\.$/, '') : fixed;
  return trimmed.replace('.', ',');
}

function sameNumber(a: string, b: string): boolean {
  const left = Number(normalizeDecimal(a));
  const right = Number(normalizeDecimal(b));
  return !Number.isNaN(left) && !Number.isNaN(right) && left === right;
}

/**
 * Composições distintas (código e data-base) dos serviços do orçamento,
 * com as auxiliares e de tempo fixo que elas usam.
 */
export function compositionOptions(
  services: {
    compositions: {
      code: string;
      description: string;
      referenceBaseDate: string;
      auxiliaryCompositions?: { code: string; description: string }[];
      fixedTimeCompositions?: { code: string; description: string }[];
    }[];
  }[],
): BudgetCompositionOption[] {
  const seen = new Map<string, BudgetCompositionOption>();
  const add = (code: string, description: string, base: string, suffix = '') => {
    const value = `${code}|${base}`;
    if (code && base && !seen.has(value)) {
      seen.set(value, {
        value,
        code,
        referenceBaseDate: base,
        label: `${description && description !== code ? `${code} — ${description}` : code} (${formatMonthYear(base)})${suffix}`,
      });
    }
  };
  for (const service of services) {
    for (const composition of service.compositions) {
      add(composition.code, composition.description, composition.referenceBaseDate);
    }
  }
  for (const service of services) {
    for (const composition of service.compositions) {
      for (const child of [
        ...(composition.auxiliaryCompositions ?? []),
        ...(composition.fixedTimeCompositions ?? []),
      ]) {
        add(child.code, child.description, composition.referenceBaseDate, ' · auxiliar');
      }
    }
  }
  return [...seen.values()];
}
