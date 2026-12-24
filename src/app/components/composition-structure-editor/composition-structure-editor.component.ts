import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable, Subscription, filter, switchMap } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { formatMonthYear, formatNumber, normalizeDecimal } from '../../core/format/format';
import {
  ApiCompositionStructure,
  ApiCompositionStructureSummary,
  ApiOwnItem,
  ApiRemovedStructureItem,
  ApiStructureItemStatus,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { refreshView } from '../../core/view/refresh-view';
import {
  DraftItem,
  STRUCTURE_GROUPS,
  STRUCTURE_GROUP_LABELS,
  editableDecimal,
  groupAfterCode,
  isTransportGroup,
  sameNumber,
} from './structure-editing';
import { IconComponent } from '../icon/icon.component';

/**
 * Estrutura da composição no orçamento (13, passo 2), editada na própria
 * tela da composição. "Editar estrutura" copia a composição do SICRO na
 * data-base de referência dela (ou abre a cópia que já existe); a cópia vale
 * para o orçamento inteiro: uma auxiliar alterada muda todas as composições
 * que a usam. "Voltar ao SICRO" apaga a cópia.
 *
 * Fechar sem gravar uma cópia recém-feita a apaga: o orçamento só guarda
 * estrutura que alguém gravou.
 */
@Component({
  selector: 'app-composition-structure-editor',
  imports: [IconComponent, FormsModule],
  templateUrl: './composition-structure-editor.component.html',
  styleUrl: './composition-structure-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompositionStructureEditorComponent {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly api = inject(BudgetApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId = input.required<string>();
  readonly code = input.required<string>();
  /** Data-base de referência (AAAA-MM-DD). */
  readonly referenceBaseDate = input.required<string>();
  readonly projectId = input<string | null>(null);

  /** A estrutura gravada ou apagada: o cálculo da tela muda. */
  readonly changed = output<void>();

  readonly groupLabels = STRUCTURE_GROUP_LABELS;
  readonly groups = STRUCTURE_GROUPS;
  readonly isTransport = isTransportGroup;
  readonly formatMonthYear = formatMonthYear;

  /** Cópia do orçamento desta composição; null = usa a do SICRO. */
  readonly summary = signal<ApiCompositionStructureSummary | null>(null);
  readonly finalized = signal(false);
  readonly loaded = signal(false);
  /** UC-19: itens próprios ativos do domínio do projeto (sugestões do código). */
  readonly ownItems = signal<ApiOwnItem[]>([]);

  saving = false;
  error = '';
  message = '';

  /** Estrutura aberta no editor. */
  current: ApiCompositionStructure | null = null;
  /** Cópia feita ao abrir o editor: apagada se fechar sem gravar. */
  private copiedNow = false;
  production = '';
  fic = '';
  justification = '';
  items: DraftItem[] = [];
  removed: ApiRemovedStructureItem[] = [];
  private nextKey = 1;

  private listSubscription: Subscription | null = null;

  constructor() {
    effect(() => {
      const budgetId = this.budgetId();
      const code = this.code();
      const base = this.referenceBaseDate();
      untracked(() => this.load(budgetId, code, base));
    });
    effect(() => {
      const projectId = this.projectId();
      untracked(() => this.loadOwnItems(projectId));
    });
    inject(DestroyRef).onDestroy(() => {
      this.listSubscription?.unsubscribe();
      this.discardFreshCopy();
    });
  }

  /** Só quem consulta as estruturas do orçamento vê o bloco. */
  get visible(): boolean {
    return this.auth.can('budget-engine/listar-estruturas-composicao');
  }

  get canEdit(): boolean {
    return !this.finalized() && this.auth.can('budget-engine/gravar-estrutura-composicao');
  }

  private load(budgetId: string, code: string, base: string): void {
    this.listSubscription?.unsubscribe();
    this.discardFreshCopy();
    this.current = null;
    this.summary.set(null);
    this.loaded.set(false);
    this.error = '';
    this.message = '';
    if (!budgetId || !code || !base || !this.visible) {
      return;
    }
    this.listSubscription = this.api
      .listCompositionStructures(budgetId)
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (response) => {
          this.finalized.set(response.budget_status === 'FINALIZED');
          this.summary.set(
            response.results.find((item) => item.code === code && item.reference_base_date === base) ?? null,
          );
          this.loaded.set(true);
        },
        error: (error) => {
          this.error = apiErrorMessage(error);
          this.loaded.set(true);
        },
      });
  }

  private loadOwnItems(projectId: string | null): void {
    this.ownItems.set([]);
    if (!projectId || !this.auth.can('budget-engine/listar-itens-proprios')) {
      return;
    }
    this.api.listOwnItems({ projectId, active: true }).pipe(refreshView(this.cdr)).subscribe({
      next: (response) => this.ownItems.set(response.results),
      error: () => undefined,
    });
  }

  /** Abre a cópia do orçamento; sem cópia, copia do SICRO. */
  edit(): void {
    const summary = this.summary();
    if (summary) {
      this.run(this.api.getCompositionStructure(summary.id), (structure) => this.show(structure));
      return;
    }
    if (!this.canEdit) {
      return;
    }
    this.run(this.api.copyCompositionStructure(this.budgetId(), this.code(), this.referenceBaseDate()), (structure) => {
      this.copiedNow = true;
      this.show(structure);
      this.message = `${structure.code} copiada do SICRO: altere os itens e grave.`;
    });
  }

  close(): void {
    this.discardFreshCopy();
    this.current = null;
    this.message = '';
  }

  /** Cópia recém-feita e não gravada: o orçamento volta a usar o SICRO. */
  private discardFreshCopy(): void {
    const current = this.current;
    if (this.copiedNow && current) {
      this.api.deleteCompositionStructure(current.id).subscribe({ error: () => undefined });
    }
    this.copiedNow = false;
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
        this.copiedNow = false;
        this.current = null;
        this.summary.set(structure);
        this.message = `Estrutura de ${structure.code} gravada: vale em todo o orçamento.`;
        this.changed.emit();
      },
    );
  }

  backToSicro(): void {
    const summary = this.summary();
    if (!summary) {
      return;
    }
    this.dialog
      .confirm(`${summary.code} volta à estrutura do SICRO em todo o orçamento?`, {
        danger: true,
        confirmLabel: 'Voltar ao SICRO',
      })
      .pipe(
        filter(Boolean),
        switchMap(() => {
          this.saving = true;
          return this.api.deleteCompositionStructure(summary.id);
        }),
        refreshView(this.cdr),
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.copiedNow = false;
          this.current = null;
          this.summary.set(null);
          this.message = `${summary.code} voltou à estrutura do SICRO.`;
          this.changed.emit();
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
