import {
  Component,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { Project } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { AuthService } from '../../../core/auth/auth.service';
import { refreshView } from '../../../core/view/refresh-view';
import { IconComponent } from '../../../components/icon/icon.component';

@Component({
  selector: 'app-projects-page',
  imports: [ReactiveFormsModule, RouterLink, IconComponent],
  templateUrl: './projects-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './projects-page.component.scss',
})
export class ProjectsPageComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  pageTitle = 'Projetos';

  private readonly projectService = inject(ProjectService);

  private readonly auth = inject(AuthService);

  /** Equipes do usuário, para escolher a dona do projeto. */
  readonly teams = () => this.auth.user()?.teams ?? [];

  /** Sem /me ainda (ou nos testes), mostra; o gateway confere de novo. */
  readonly canCreate = () =>
    !this.auth.user() || this.auth.can('budget-engine/criar-projeto');

  /** Equipe dona do projeto novo (opcional). */
  readonly teamControl = new FormControl<number | null>(null);

  teamName(teamId: number | null | undefined): string {
    return this.teams().find((team) => team.id === teamId)?.name ?? '';
  }

  readonly projects = signal<Project[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly showCreateForm = signal(false);
  readonly isSaving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly projectForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)],
    }),
  });

  constructor() {
    this.load();
  }

  get budgetTotal(): number {
    return this.projects().reduce(
      (total, project) => total + project.budgetCount,
      0,
    );
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.projectService.loadProjects().pipe(refreshView(this.cdr)).subscribe({
      next: (projects) => {
        this.projects.set(projects);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.isLoading.set(false);
      },
    });
  }

  openCreateProject(): void {
    this.projectForm.reset();
    this.teamControl.setValue(null);
    this.saveError.set(null);
    this.showCreateForm.set(true);
  }

  cancelCreateProject(): void {
    this.showCreateForm.set(false);
  }

  createProject(): void {
    if (this.projectForm.invalid || this.isSaving()) {
      this.projectForm.markAllAsTouched();
      return;
    }

    this.isSaving.set(true);
    this.saveError.set(null);

    this.projectService
      .createProject({
        ...this.projectForm.getRawValue(),
        ...(this.teamControl.value
          ? { teamId: Number(this.teamControl.value) }
          : {}),
      })
      .pipe(refreshView(this.cdr))
      .subscribe({
        next: (project) => {
          this.projects.update((projects) =>
            [...projects, project].sort((a, b) => a.code.localeCompare(b.code)),
          );
          this.showCreateForm.set(false);
          this.isSaving.set(false);
        },
        error: (error: unknown) => {
          this.saveError.set(apiErrorMessage(error));
          this.isSaving.set(false);
        },
      });
  }
}
