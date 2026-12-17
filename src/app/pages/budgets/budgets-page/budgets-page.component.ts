import {
  Component,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { RouterLink } from '@angular/router';

import { forkJoin, of, switchMap } from 'rxjs';

import { Budget } from '../../../models/budget.model';
import { Project } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { BUDGET_STATUS_LABELS } from '../../projects/project-page/project-page.component';
import { formatMonthYear } from '../../../core/format/format';
import { refreshView } from '../../../core/view/refresh-view';

export interface BudgetRow {
  project: Project;
  budget: Budget;
}

/**
 * Visão geral dos orçamentos de todos os projetos. Novos
 * orçamentos são criados dentro do projeto.
 */
@Component({
  selector: 'app-budgets-page',
  imports: [RouterLink],
  templateUrl: './budgets-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './budgets-page.component.scss',
})
export class BudgetsPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  /** Data-base em MM/AAAA (core/format). */
  readonly formatMonthYear = formatMonthYear;

  private readonly projectService = inject(ProjectService);

  readonly pageTitle = 'Orçamentos';

  readonly statusLabels = BUDGET_STATUS_LABELS;

  readonly rows = signal<BudgetRow[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly activeCount = computed(
    () => this.rows().filter((row) => row.budget.status === 'ACTIVE').length,
  );

  readonly finalizedCount = computed(
    () => this.rows().filter((row) => row.budget.status === 'FINALIZED').length,
  );

  constructor() {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.projectService
      .loadProjects()
      .pipe(
        switchMap((projects) =>
          projects.length === 0
            ? of([] as Project[])
            : forkJoin(
                projects.map((project) =>
                  this.projectService.loadProject(project.id),
                ),
              ),
        ),
      )
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (projects) => {
          this.rows.set(
            projects.flatMap((project) =>
              project.budgets.map((budget) => ({ project, budget })),
            ),
          );
          this.isLoading.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(apiErrorMessage(error));
          this.isLoading.set(false);
        },
      });
  }
}
