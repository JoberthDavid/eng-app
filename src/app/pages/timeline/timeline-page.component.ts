import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { ActivatedRoute, RouterLink } from '@angular/router';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { apiErrorMessage } from '../../core/api/api-error';

import {
  TimelineData,
  TimelineMonth,
  TimelineRow,
  TimelineSchedule,
  TimelineTarget,
  TimelineView,
} from '../../models/timeline.models';

import {
  TimelineService,
  formatTimelinePercent,
} from '../../services/timeline.service';

import { TimelineCurveComponent } from './timeline-curve/timeline-curve.component';
import { formatMonthYear } from '../../core/format/format';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { refreshView } from '../../core/view/refresh-view';

const MAX_DURATION = 120;

/** Folga da soma dos percentuais de um serviço, igual à do backend. */
const SUM_TOLERANCE = 0.01;

/** 100 % divididos igualmente, com 4 casas; o último mês fecha a soma. */
export function evenPercentages(months: number): number[] {
  const share = Math.round((100 / months) * 10_000) / 10_000;
  const values = Array.from({ length: months }, () => share);
  values[months - 1] =
    Math.round((100 - share * (months - 1)) * 10_000) / 10_000;
  return values;
}

function nextMonth(): string {
  const today = new Date();
  const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  selector: 'app-timeline-page',
  imports: [RouterLink, ReactiveFormsModule, TimelineCurveComponent],
  templateUrl: './timeline-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './timeline-page.component.scss',
})
export class TimelinePageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  /** Data-base em MM/AAAA (core/format). */
  readonly formatMonthYear = formatMonthYear;

  private readonly route = inject(ActivatedRoute);

  private readonly timelineService = inject(TimelineService);

  private readonly dialog = inject(ConfirmDialogService);

  readonly budgetId: string | null =
    this.route.snapshot.paramMap.get('budgetId');

  /** Cronograma de um plano de trabalho (UC12); null no do orçamento. */
  readonly planId: string | null =
    this.route.snapshot.paramMap.get('planId');

  readonly formatPercent = formatTimelinePercent;

  data: TimelineData | null = null;

  loading = true;

  notFound = false;

  loadError = '';

  saving = false;

  actionError = '';

  selectedYear = '';

  view: TimelineView = 'PERCENTUAL';

  /** Percentuais em edição, por serviço; null fora do modo de edição. */
  draft: Map<number, number[]> | null = null;

  readonly configurationForm = new FormGroup({
    durationMonths: new FormControl(12, {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.min(1),
        Validators.max(MAX_DURATION),
      ],
    }),
    startMonth: new FormControl(nextMonth(), {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\d{4}-\d{2}$/)],
    }),
  });

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    if (!this.budgetId) {
      this.loading = false;
      this.notFound = true;
      return;
    }

    this.loading = true;
    this.loadError = '';

    this.timelineService.getTimeline(this.budgetId, this.planId).pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.loading = false;
        if (data === null) {
          this.notFound = true;
          return;
        }
        this.apply(data);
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

  get schedule(): TimelineSchedule | null {
    return this.data?.schedule ?? null;
  }

  /** Finalizado, ou a soma dos cronogramas dos planos (UC12). */
  get readOnly(): boolean {
    return this.data?.status === 'FINALIZED' || !!this.data?.aggregated;
  }

  private get target(): TimelineTarget {
    return {
      budgetId: this.data?.budgetId ?? Number(this.budgetId),
      planId: this.planId ? Number(this.planId) : null,
    };
  }

  /** Volta para a lista de planos com o plano escolhido. */
  get planQuery(): Record<string, string> {
    return this.planId ? { plano: this.planId } : {};
  }

  get editing(): boolean {
    return this.draft !== null;
  }

  private apply(data: TimelineData): void {
    this.data = data;
    this.draft = null;

    const schedule = data.schedule;

    if (schedule) {
      this.configurationForm.setValue({
        durationMonths: schedule.durationMonths,
        startMonth: schedule.startMonth,
      });

      if (!this.years.includes(this.selectedYear)) {
        this.selectedYear = this.years[0] ?? '';
      }
    }

    if (this.readOnly) {
      this.configurationForm.disable();
    } else {
      this.configurationForm.enable();
    }
  }

  // ==========================================================
  // MESES E LINHAS
  // ==========================================================

  get years(): string[] {
    return [...new Set(this.schedule?.months.map((month) => month.year) ?? [])];
  }

  get visibleMonths(): TimelineMonth[] {
    return (
      this.schedule?.months.filter(
        (month) => month.year === this.selectedYear,
      ) ?? []
    );
  }

  get hasDefaultRows(): boolean {
    return this.schedule?.rows.some((row) => row.defaultDistribution) ?? false;
  }

  selectYear(year: string): void {
    this.selectedYear = year;
  }

  selectView(view: TimelineView): void {
    this.view = view;
  }

  isPercentageView(): boolean {
    return this.view === 'PERCENTUAL';
  }

  percentages(row: TimelineRow): number[] {
    return this.draft?.get(row.serviceId) ?? row.percentages;
  }

  cellValue(row: TimelineRow, month: TimelineMonth): string {
    const index = month.number - 1;

    if (this.isPercentageView()) {
      return formatTimelinePercent(this.percentages(row)[index] ?? 0);
    }

    return row.values?.[index] ?? '—';
  }

  monthTotal(month: TimelineMonth): string {
    const totals = this.schedule?.totals;
    const index = month.number - 1;

    if (!totals) {
      return '—';
    }

    return this.isPercentageView()
      ? formatTimelinePercent(totals.monthlyPercentages[index])
      : totals.monthlyValues[index];
  }

  accumulated(month: TimelineMonth): string {
    const totals = this.schedule?.totals;
    const index = month.number - 1;

    if (!totals) {
      return '—';
    }

    return this.isPercentageView()
      ? formatTimelinePercent(totals.accumulatedPercentages[index])
      : totals.accumulatedValues[index];
  }

  // ==========================================================
  // CONFIGURAÇÃO
  // ==========================================================

  saveConfiguration(): void {
    if (this.configurationForm.invalid || this.readOnly || !this.data) {
      this.configurationForm.markAllAsTouched();
      return;
    }

    const configuration = this.configurationForm.getRawValue();
    const current = this.schedule;

    const target = this.target;
    const save = () =>
      this.run(this.timelineService.saveTimeline(target, configuration));

    if (!current || configuration.durationMonths === current.durationMonths) {
      save();
      return;
    }

    this.dialog.confirmThen(
      'Mudar o prazo redistribui todos os serviços igualmente pelos meses. Continuar?',
      save,
      { confirmLabel: 'Mudar o prazo', danger: false, view: this.cdr },
    );
  }

  deleteSchedule(): void {
    if (!this.data || this.readOnly) {
      return;
    }

    const target = this.target;

    this.dialog.confirmThen(
      target.planId ? 'Excluir o cronograma deste plano de trabalho?' : 'Excluir o cronograma deste orçamento?',
      () => {

        this.saving = true;
        this.actionError = '';

        this.timelineService.deleteTimeline(target).pipe(refreshView(this.cdr)).subscribe({
          next: () => {
            this.saving = false;
            this.selectedYear = '';
            this.configurationForm.reset();
            this.load();
          },
          error: (error) => {
            this.saving = false;
            this.actionError = apiErrorMessage(error);
          },
        });
      },
      { view: this.cdr },
    );
  }

  // ==========================================================
  // EDIÇÃO DA DISTRIBUIÇÃO
  // ==========================================================

  startEditing(): void {
    if (!this.schedule || this.readOnly) {
      return;
    }

    this.view = 'PERCENTUAL';
    this.actionError = '';
    this.draft = new Map(
      this.schedule.rows.map((row) => [row.serviceId, [...row.percentages]]),
    );
  }

  cancelEditing(): void {
    this.draft = null;
    this.actionError = '';
  }

  setPercentage(row: TimelineRow, month: TimelineMonth, event: Event): void {
    const values = this.draft?.get(row.serviceId);

    if (!values) {
      return;
    }

    const raw = (event.target as HTMLInputElement).value.replace(',', '.');
    const value = Number(raw);

    values[month.number - 1] = Number.isFinite(value) ? value : 0;
  }

  distributeEvenly(row: TimelineRow): void {
    if (this.draft && this.schedule) {
      this.draft.set(
        row.serviceId,
        evenPercentages(this.schedule.durationMonths),
      );
    }
  }

  rowSum(row: TimelineRow): number {
    return this.percentages(row).reduce((sum, value) => sum + value, 0);
  }

  rowIsValid(row: TimelineRow): boolean {
    return (
      Math.abs(this.rowSum(row) - 100) <= SUM_TOLERANCE &&
      this.percentages(row).every((value) => value >= 0 && value <= 100)
    );
  }

  get draftIsValid(): boolean {
    return this.schedule?.rows.every((row) => this.rowIsValid(row)) ?? false;
  }

  saveDistribution(): void {
    const schedule = this.schedule;

    if (!this.draft || !schedule || !this.data) {
      return;
    }

    if (!this.draftIsValid) {
      this.actionError = 'Os percentuais de cada serviço precisam somar 100 %.';
      return;
    }

    this.run(
      this.timelineService.saveTimeline(
        this.target,
        {
          durationMonths: schedule.durationMonths,
          startMonth: schedule.startMonth,
        },
        [...this.draft].map(([serviceId, percentages]) => ({
          serviceId,
          percentages,
        })),
      ),
    );
  }

  // ==========================================================
  // RELATÓRIO
  // ==========================================================

  printReport(): void {
    window.print();
  }

  // ==========================================================
  // APOIO
  // ==========================================================

  private run(request: ReturnType<TimelineService['saveTimeline']>): void {
    this.saving = true;
    this.actionError = '';

    request.pipe(refreshView(this.cdr)).subscribe({
      next: (data) => {
        this.saving = false;
        this.apply(data);
      },
      error: (error) => {
        this.saving = false;
        this.actionError = apiErrorMessage(error);
      },
    });
  }
}
