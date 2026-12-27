import {
  Component,
  DestroyRef,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { UpperCasePipe } from '@angular/common';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  AbcCompositionResult,
  AbcInputGroup,
  AbcInputGroupResult,
  AbcInputsCache,
  AbcInputsResult,
  AbcSummary,
  AbcTab,
} from '../../../models/abc.models';

import { AbcService } from '../../../services/abc-composition.service';

import { AbcParetoChartComponent } from './abc-pareto-chart/abc-pareto-chart.component';
import { formatMonthYear } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';
import { IconComponent } from '../../../components/icon/icon.component';

const INPUT_GROUP: Partial<Record<AbcTab, AbcInputGroup>> = {
  MATERIALS: 'MA',
  EQUIPMENT: 'EQ',
  LABOR: 'MO',
};

const TAB_LABEL: Record<AbcTab, string> = {
  COMPOSITIONS: 'Composições',
  MATERIALS: 'Materiais',
  EQUIPMENT: 'Equipamentos',
  LABOR: 'Mão de obra',
};

/** Nome dos itens de cada grupo, para títulos e descrições. */
const GROUP_NOUN: Record<AbcInputGroup, string> = {
  MA: 'materiais',
  EQ: 'equipamentos',
  MO: 'mão de obra',
};

@Component({
  selector: 'app-abc-compositions-page',
  imports: [IconComponent, AbcParetoChartComponent, RouterLink, UpperCasePipe],
  templateUrl: './abc-compositions-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './abc-compositions-page.component.scss',
})
export class AbcCompositionsPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  /** Data-base em MM/AAAA (core/format). */
  readonly formatMonthYear = formatMonthYear;

  private readonly route = inject(ActivatedRoute);

  private readonly abcService = inject(AbcService);

  private readonly destroyRef = inject(DestroyRef);

  readonly budgetId: string | null =
    this.route.snapshot.paramMap.get('budgetId');

  readonly tabs: AbcTab[] = ['COMPOSITIONS', 'MATERIALS', 'EQUIPMENT', 'LABOR'];

  selectedTab: AbcTab = 'COMPOSITIONS';

  // ==========================================================
  // COMPOSIÇÕES (UC3)
  // ==========================================================

  compositions: AbcCompositionResult | null = null;

  compositionsLoading = false;

  /** Orçamento inexistente no budget-engine. */
  compositionsNotFound = false;

  compositionsError = '';

  /** Mensagens do cálculo (sem custo não há curva). */
  compositionIssues: string[] = [];

  // ==========================================================
  // INSUMOS (UC7): carregados na primeira vez que uma aba de
  // insumos é aberta; a mesma resposta serve às três abas.
  // ==========================================================

  inputs: AbcInputsResult | null = null;

  inputsLoaded = false;

  inputsLoading = false;

  inputsError = '';

  inputIssues: string[] = [];

  /** De onde veio a valorização das composições (cache ou cálculo). */
  inputCache: AbcInputsCache | null = null;

  constructor() {
    this.loadCompositions();
  }

  loadCompositions(): void {
    if (!this.budgetId) {
      this.compositionsNotFound = true;
      return;
    }

    this.compositionsLoading = true;
    this.compositionsError = '';

    this.abcService
      .getCompositions(this.budgetId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (load) => {
          this.compositionsLoading = false;
          this.compositionsNotFound = load === null;
          this.compositions = load?.result ?? null;
          this.compositionIssues = load?.issues ?? [];
        },
        error: () => {
          this.compositionsLoading = false;
          this.compositions = null;
          this.compositionsError =
            'Não foi possível calcular a curva ABC. Tente novamente.';
        },
      });
  }

  /** refresh: recalcula todas as composições, sem o cache do budget-engine. */
  loadInputs(refresh = false): void {
    if (!this.budgetId) {
      return;
    }

    this.inputsLoading = true;
    this.inputsError = '';

    this.abcService
      .getInputs(this.budgetId, refresh)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (load) => {
          this.inputsLoading = false;
          this.inputsLoaded = true;
          this.inputs = load?.result ?? null;
          this.inputIssues = load?.issues ?? [];
          this.inputCache = load?.cache ?? null;
        },
        error: () => {
          this.inputsLoading = false;
          this.inputs = null;
          this.inputsError =
            'Não foi possível calcular a curva ABC dos insumos. Tente novamente.';
        },
      });
  }

  /** Texto sobre a origem da valorização, sob a conciliação. */
  get inputCacheText(): string {
    const cache = this.inputCache;

    if (!cache || cache.hits + cache.misses === 0) {
      return '';
    }

    if (cache.refreshed) {
      return `${plural(cache.misses, 'composição recalculada', 'composições recalculadas')} agora.`;
    }

    const parts = [];
    if (cache.hits) {
      parts.push(`${plural(cache.hits, 'composição', 'composições')} do cache`);
    }
    if (cache.misses) {
      parts.push(`${plural(cache.misses, 'calculada', 'calculadas')} agora`);
    }
    return `Valorização: ${parts.join(', ')}.`;
  }

  // ==========================================================
  // ABAS
  // ==========================================================

  selectTab(tab: AbcTab): void {
    this.selectedTab = tab;

    if (this.isInputTab && !this.inputsLoaded && !this.inputsLoading) {
      this.loadInputs();
    }
  }

  isTab(tab: AbcTab): boolean {
    return this.selectedTab === tab;
  }

  labelOf(tab: AbcTab): string {
    return TAB_LABEL[tab];
  }

  get tabLabel(): string {
    return TAB_LABEL[this.selectedTab];
  }

  get isInputTab(): boolean {
    return this.selectedTab !== 'COMPOSITIONS';
  }

  get inputGroup(): AbcInputGroupResult | null {
    const group = INPUT_GROUP[this.selectedTab];
    return group && this.inputs ? this.inputs.groups[group] : null;
  }

  get isEquipment(): boolean {
    return this.selectedTab === 'EQUIPMENT';
  }

  get groupNoun(): string {
    const group = INPUT_GROUP[this.selectedTab];
    return group ? GROUP_NOUN[group] : 'composições';
  }

  // ==========================================================
  // RESUMO
  // ==========================================================

  get referenceDate(): string {
    return (
      (this.isInputTab
        ? this.inputs?.referenceDate
        : this.compositions?.referenceDate) ?? '—'
    );
  }

  get currentSummary(): Required<AbcSummary> | null {
    if (this.isInputTab) {
      return this.inputGroup?.summary ?? null;
    }

    if (!this.compositions) {
      return null;
    }

    return {
      totalCost: this.compositions.totalCost,
      itemCount: this.compositions.compositionCount,
      classACount: this.compositions.classACount,
      classBCount: this.compositions.classBCount,
      classCCount: this.compositions.classCCount,
      classAParticipation: this.compositions.classAParticipation,
      classBParticipation: this.compositions.classBParticipation,
      classCParticipation: this.compositions.classCParticipation,
    };
  }
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
