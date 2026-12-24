import {
  Component,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { Project } from '../../../models/project.model';
import { Budget } from '../../../models/budget.model';
import { BUDGET_STATUS_LABELS } from '../../../models/budget.model';
import { ProjectService } from '../../../services/project.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { formatMonthYear } from '../../../core/format/format';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { refreshView } from '../../../core/view/refresh-view';
import { IconComponent } from '../../../components/icon/icon.component';

export { BUDGET_STATUS_LABELS };

@Component({
  selector: 'app-project-page',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './project-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './project-page.component.scss',
})
export class ProjectPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  /** Data-base em MM/AAAA (core/format). */
  readonly formatMonthYear = formatMonthYear;

  private readonly route = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly auth = inject(AuthService);

  private readonly dialog = inject(ConfirmDialogService);

  /** Equipes do usuário (escolha da equipe dona do projeto). */
  readonly teams = () => this.auth.user()?.teams ?? [];

  /** Só o dono (ou superusuário) muda a equipe; o budget-engine confere. */
  readonly canChangeTeam = () => {
    const user = this.auth.user();
    const project = this.project();
    return (
      !!user &&
      !!project &&
      (!!user.is_superuser ||
        String(project.ownerUserId ?? '') === String(user.id))
    );
  };

  readonly teamControl = new FormControl<number | null>(null);

  teamName(teamId: number | null | undefined): string {
    return (
      this.teams().find((team) => team.id === teamId)?.name ??
      (teamId ? `Equipe ${teamId}` : 'Só o dono')
    );
  }

  private readonly projectService = inject(ProjectService);

  readonly statusLabels = BUDGET_STATUS_LABELS;

  readonly project = signal<Project | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly showCreateBudgetForm = signal(false);
  readonly isSaving = signal(false);
  readonly saveError = signal<string | null>(null);

  /* Edição e exclusão do projeto e dos orçamentos. */
  readonly showEditProjectForm = signal(false);
  readonly isSavingProject = signal(false);
  readonly projectError = signal<string | null>(null);

  readonly projectForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  readonly budgetForm = new FormGroup({
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    sourceFileUf: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)],
    }),
    monetaryBaseDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    methodology: new FormControl<'SC' | 'SN'>('SC', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    typeSystem: new FormControl<'ON' | 'DS' | 'NA'>('ON', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    highway: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    snv: new FormControl('', {
      nonNullable: true,
    }),
    // UC12: quantidades digitadas no orçamento ou soma dos planos de trabalho.
    quantitySource: new FormControl<'MANUAL' | 'WORK_PLANS'>('MANUAL', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  constructor() {
    this.load();
  }

  load(): void {
    const projectId = this.route.snapshot.paramMap.get('id');

    if (!projectId) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.loadError.set(null);

    this.projectService.loadProject(projectId).pipe(refreshView(this.cdr)).subscribe({
      next: (project) => {
        this.project.set(project);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.isLoading.set(false);
      },
    });
  }

  openCreateBudget(): void {
    this.budgetForm.reset({
      description: '',
      sourceFileUf: '',
      monetaryBaseDate: '',
      methodology: 'SC',
      typeSystem: 'ON',
      highway: '',
      snv: '',
      quantitySource: 'MANUAL',
    });

    this.saveError.set(null);
    this.showCreateBudgetForm.set(true);
  }

  cancelCreateBudget(): void {
    this.showCreateBudgetForm.set(false);
  }

  createBudget(): void {
    const project = this.project();

    if (!project || this.budgetForm.invalid || this.isSaving()) {
      this.budgetForm.markAllAsTouched();
      return;
    }

    const form = this.budgetForm.getRawValue();

    this.isSaving.set(true);
    this.saveError.set(null);

    this.projectService
      .createBudget(project.id, {
        description: form.description.trim(),
        source_file_uf: form.sourceFileUf.trim().toUpperCase(),
        monetary_base_date: form.monetaryBaseDate,
        methodology: form.methodology,
        type_system: form.typeSystem,
        domains: this.buildDomains(form.highway, form.snv),
        quantity_source: form.quantitySource,
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: () => {
          // O serviço já incluiu o orçamento no projeto em cache.
          this.project.set({ ...project });
          this.showCreateBudgetForm.set(false);
          this.isSaving.set(false);
        },
        error: (error: unknown) => {
          this.saveError.set(apiErrorMessage(error));
          this.isSaving.set(false);
        },
      });
  }

  /**
   * Um trecho por SNV informado (separados por vírgula), todos
   * na mesma rodovia; sem SNV, um trecho só com a rodovia.
   */
  private buildDomains(highway: string, snv: string) {
    const snvs = snv
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    return (snvs.length > 0 ? snvs : ['']).map((item) => ({
      highway: highway.trim(),
      initial_km: null,
      final_km: null,
      snv: item,
    }));
  }

  openEditProject(): void {
    const project = this.project();

    if (!project) {
      return;
    }

    this.projectForm.reset({
      code: project.code,
      description: project.description,
    });
    this.teamControl.setValue(project.teamId ?? null);

    this.projectError.set(null);
    this.showEditProjectForm.set(true);
  }

  cancelEditProject(): void {
    this.showEditProjectForm.set(false);
  }

  updateProject(): void {
    const project = this.project();

    if (!project || this.projectForm.invalid || this.isSavingProject()) {
      this.projectForm.markAllAsTouched();
      return;
    }

    const form = this.projectForm.getRawValue();

    this.isSavingProject.set(true);
    this.projectError.set(null);

    const team =
      this.teamControl.value === null ? null : Number(this.teamControl.value);
    const teamChanged = team !== (project.teamId ?? null);

    this.projectService
      .updateProject(project.id, {
        code: form.code.trim(),
        description: form.description.trim(),
        ...(teamChanged ? { teamId: team } : {}),
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (updated) => {
          this.project.set({ ...updated });
          this.showEditProjectForm.set(false);
          this.isSavingProject.set(false);
        },
        error: (error: unknown) => {
          this.projectError.set(apiErrorMessage(error));
          this.isSavingProject.set(false);
        },
      });
  }

  /** O budget-engine recusa (409) projeto que ainda tem orçamentos. */
  deleteProject(): void {
    const project = this.project();

    if (!project || this.isSavingProject()) {
      return;
    }

    this.dialog.confirmThen(
      `Excluir o projeto ${project.code}?`,
      () => {
        this.isSavingProject.set(true);
        this.projectError.set(null);

        this.projectService.deleteProject(project.id).pipe(refreshView(this.cdr)).subscribe({
          next: () => {
            this.isSavingProject.set(false);
            this.router.navigate(['/projetos']);
          },
          error: (error: unknown) => {
            this.projectError.set(apiErrorMessage(error));
            this.isSavingProject.set(false);
          },
        });
      },
      { view: this.cdr },
    );
  }

  /** Só orçamento em rascunho pode ser excluído. */
  deleteBudget(budget: Budget): void {
    const project = this.project();

    if (!project || this.isSavingProject()) {
      return;
    }

    this.dialog.confirmThen(
      `Excluir o orçamento ${budget.description || budget.id}, ` +
        'com todos os serviços e composições?',
      () => {
        this.isSavingProject.set(true);
        this.projectError.set(null);

        this.projectService.deleteBudget(budget.id).pipe(refreshView(this.cdr)).subscribe({
          next: () => {
            // O serviço já tirou o orçamento do projeto em cache.
            this.project.set({ ...project });
            this.isSavingProject.set(false);
          },
          error: (error: unknown) => {
            this.projectError.set(apiErrorMessage(error));
            this.isSavingProject.set(false);
          },
        });
      },
      { view: this.cdr },
    );
  }
}
