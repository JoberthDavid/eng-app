import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { Project } from '../../../models/project.model';
import { ProjectService } from '../../../services/project.service';
import { apiErrorMessage } from '../../../core/api/api-error';

@Component({
  selector: 'app-projects-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './projects-page.component.html',
  styleUrl: './projects-page.component.scss'
})
export class ProjectsPageComponent {
  pageTitle = 'Projetos';

  private readonly projectService = inject(ProjectService);

  readonly projects = signal<Project[]>([]);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly showCreateForm = signal(false);
  readonly isSaving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly projectForm = new FormGroup({
    code: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)]
    }),
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(200)]
    })
  });

  constructor() {
    this.load();
  }

  get budgetTotal(): number {
    return this.projects().reduce(
      (total, project) => total + project.budgetCount,
      0
    );
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.projectService.loadProjects().subscribe({
      next: projects => {
        this.projects.set(projects);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.isLoading.set(false);
      }
    });
  }

  openCreateProject(): void {
    this.projectForm.reset();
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
      .createProject(this.projectForm.getRawValue())
      .subscribe({
        next: project => {
          this.projects.update(projects =>
            [...projects, project].sort((a, b) =>
              a.code.localeCompare(b.code)
            )
          );
          this.showCreateForm.set(false);
          this.isSaving.set(false);
        },
        error: (error: unknown) => {
          this.saveError.set(apiErrorMessage(error));
          this.isSaving.set(false);
        }
      });
  }
}
