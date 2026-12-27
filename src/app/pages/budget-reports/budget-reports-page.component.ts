import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute } from '@angular/router';

import { apiErrorMessage } from '../../core/api/api-error';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiBudgetReport,
  ApiReportFile,
  ApiReportSection,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { IconComponent } from '../../components/icon/icon.component';

/** Seções que sempre saem (resumo e planilha do orçamento). */
export const FIXED_SECTIONS = ['summary', 'spreadsheet'];

/** Intervalo da consulta enquanto um relatório é gerado. */
export const POLL_MS = 3000;

export function isActive(report: ApiBudgetReport): boolean {
  return report.status === 'PENDING' || report.status === 'RUNNING';
}

export function formatSize(bytes: number): string {
  if (!bytes) {
    return '';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Arquivo em base64 (o gateway só repassa JSON) para Blob. */
export function fileBlob(file: ApiReportFile): Blob {
  const binary = atob(file.content_base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: file.content_type });
}

/**
 * Relatórios do orçamento (orcamentos/:budgetId/relatorios): planilha XLSX
 * com o orçamento, as composições usadas (principais e auxiliares, com a
 * marcha de cálculo de cada uma) e as telas de cálculo escolhidas. A
 * geração roda no budget-engine em segundo plano; a tela consulta o
 * andamento até o arquivo ficar pronto.
 */
@Component({
  selector: 'app-budget-reports-page',
  imports: [IconComponent, DatePipe],
  templateUrl: './budget-reports-page.component.html',
  styleUrl: './budget-reports-page.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetReportsPageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);

  private readonly api = inject(BudgetApiService);

  private readonly dialog = inject(ConfirmDialogService);

  private readonly destroyRef = inject(DestroyRef);

  readonly budgetId = this.route.snapshot.paramMap.get('budgetId') ?? '';

  readonly sections = signal<ApiReportSection[]>([]);

  readonly reports = signal<ApiBudgetReport[]>([]);

  /** Seções marcadas (as fixas não entram: saem sempre). */
  readonly selected = signal<Set<string>>(new Set());

  readonly loading = signal(true);

  readonly error = signal('');

  readonly creating = signal(false);

  readonly downloading = signal<number | null>(null);

  readonly optionalSections = computed(() =>
    this.sections().filter((section) => !FIXED_SECTIONS.includes(section.code)),
  );

  readonly fixedLabels = computed(() =>
    this.sections()
      .filter((section) => FIXED_SECTIONS.includes(section.code))
      .map((section) => section.label)
      .join(' e '),
  );

  readonly labels = computed(
    () => new Map(this.sections().map((section) => [section.code, section.label])),
  );

  readonly running = computed(() => this.reports().some(isActive));

  readonly formatSize = formatSize;

  private pollHandle: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  ngOnInit(): void {
    this.load();
  }

  /** `keepError`: recarrega a lista sem apagar o erro de quem chamou. */
  load(keepError = false): void {
    this.loading.set(true);
    this.api.listReports(this.budgetId).subscribe({
      next: (data) => {
        const first = this.sections().length === 0;
        this.sections.set(data.sections);
        if (first) {
          this.selected.set(
            new Set(
              data.sections
                .map((section) => section.code)
                .filter((code) => !FIXED_SECTIONS.includes(code)),
            ),
          );
        }
        this.reports.set(data.reports);
        this.loading.set(false);
        if (!keepError) {
          this.error.set('');
        }
        this.schedulePoll();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  isSelected(code: string): boolean {
    return this.selected().has(code);
  }

  toggle(code: string): void {
    const next = new Set(this.selected());
    if (next.has(code)) {
      next.delete(code);
    } else {
      next.add(code);
    }
    this.selected.set(next);
  }

  /** Estado da escolha para a caixa: todas, nenhuma ou escolha manual. */
  readonly selectionMode = computed<'ALL' | 'NONE' | 'CUSTOM'>(() => {
    const total = this.optionalSections().length;
    const chosen = this.optionalSections().filter((section) => this.selected().has(section.code)).length;
    if (total > 0 && chosen === total) {
      return 'ALL';
    }
    return chosen === 0 ? 'NONE' : 'CUSTOM';
  });

  setSelectionMode(select: HTMLSelectElement): void {
    if (select.value === 'ALL' || select.value === 'NONE') {
      this.selectAll(select.value === 'ALL');
    }
    select.value = this.selectionMode();
  }

  selectAll(all: boolean): void {
    this.selected.set(
      new Set(all ? this.optionalSections().map((section) => section.code) : []),
    );
  }

  sectionList(report: ApiBudgetReport): string {
    return report.sections
      .filter((code) => !FIXED_SECTIONS.includes(code))
      .map((code) => this.labels().get(code) ?? code)
      .join(', ');
  }

  create(): void {
    if (this.creating() || this.running()) {
      return;
    }
    this.creating.set(true);
    this.error.set('');
    const sections = this.optionalSections()
      .map((section) => section.code)
      .filter((code) => this.selected().has(code));
    this.api.createReport(this.budgetId, [...FIXED_SECTIONS, ...sections]).subscribe({
      next: (report) => {
        this.creating.set(false);
        this.upsert(report);
        this.schedulePoll();
      },
      error: (err) => {
        this.creating.set(false);
        this.error.set(apiErrorMessage(err));
        this.load(true);
      },
    });
  }

  download(report: ApiBudgetReport): void {
    this.downloading.set(report.id);
    this.api.downloadReport(report.id).subscribe({
      next: (file) => {
        this.downloading.set(null);
        this.save(file);
      },
      error: (err) => {
        this.downloading.set(null);
        this.error.set(apiErrorMessage(err));
      },
    });
  }

  remove(report: ApiBudgetReport): void {
    this.dialog.confirmThen(
      'Excluir este relatório?',
      () =>
        this.api.deleteReport(report.id).subscribe({
          next: () => this.reports.set(this.reports().filter((item) => item.id !== report.id)),
          error: (err) =>
            this.error.set(apiErrorMessage(err)),
        }),
      { confirmLabel: 'Excluir' },
    );
  }

  /** Salva o arquivo pelo navegador (link temporário). */
  save(file: ApiReportFile): void {
    const url = URL.createObjectURL(fileBlob(file));
    const link = document.createElement('a');
    link.href = url;
    link.download = file.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private upsert(report: ApiBudgetReport): void {
    const others = this.reports().filter((item) => item.id !== report.id);
    this.reports.set(
      [report, ...others].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id),
    );
  }

  private schedulePoll(): void {
    this.stopPolling();
    const active = this.reports().filter(isActive);
    if (active.length === 0) {
      return;
    }
    this.pollHandle = setTimeout(() => {
      this.pollHandle = null;
      for (const report of active) {
        this.api.getReport(report.id).subscribe({
          next: (updated) => {
            this.upsert(updated);
            this.schedulePoll();
          },
          error: () => this.schedulePoll(),
        });
      }
    }, POLL_MS);
  }

  private stopPolling(): void {
    if (this.pollHandle !== null) {
      clearTimeout(this.pollHandle);
      this.pollHandle = null;
    }
  }
}
