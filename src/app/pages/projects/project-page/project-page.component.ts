import {
  Component,
  inject,
  signal
} from '@angular/core';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';

import { ActivatedRoute, RouterLink } from '@angular/router';

import { Project } from '../../../models/project.model';
import { BudgetStatus } from '../../../models/budget.model';
import { ProjectService } from '../../../services/project.service';
import { apiErrorMessage } from '../../../core/api/api-error';


export const BUDGET_STATUS_LABELS: Record<BudgetStatus, string> = {
  DRAFT: 'Rascunho',
  ACTIVE: 'Ativo',
  FINALIZED: 'Finalizado'
};


@Component({
  selector: 'app-project-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink
  ],
  templateUrl: './project-page.component.html',
  styleUrl: './project-page.component.scss'
})
export class ProjectPageComponent {

  private readonly route = inject(ActivatedRoute);

  private readonly projectService =
    inject(ProjectService);

  readonly statusLabels = BUDGET_STATUS_LABELS;

  readonly project = signal<Project | null>(null);
  readonly isLoading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly showCreateBudgetForm = signal(false);
  readonly isSaving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly budgetForm = new FormGroup({
    description: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)]
    }),
    sourceFileUf: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/^[A-Za-z]{2}$/)
      ]
    }),
    monetaryBaseDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    methodology: new FormControl<
      'SC' | 'SN'
    >('SC', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    typeSystem: new FormControl<
      'ON' | 'DS' | 'NA'
    >('ON', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    highway: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required]
    }),
    snv: new FormControl('', {
      nonNullable: true
    })
  });

  constructor() {
    this.load();
  }

  load(): void {
    const projectId =
      this.route.snapshot.paramMap.get('id');

    if (!projectId) {
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.loadError.set(null);

    this.projectService.loadProject(projectId).subscribe({
      next: project => {
        this.project.set(project);
        this.isLoading.set(false);
      },
      error: (error: unknown) => {
        this.loadError.set(apiErrorMessage(error));
        this.isLoading.set(false);
      }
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
      snv: ''
    });

    this.saveError.set(null);
    this.showCreateBudgetForm.set(true);
  }

  cancelCreateBudget(): void {
    this.showCreateBudgetForm.set(false);
  }

  createBudget(): void {
    const project = this.project();

    if (
      !project ||
      this.budgetForm.invalid ||
      this.isSaving()
    ) {
      this.budgetForm.markAllAsTouched();
      return;
    }

    const form = this.budgetForm.getRawValue();

    this.isSaving.set(true);
    this.saveError.set(null);

    this.projectService.createBudget(project.id, {
      description: form.description.trim(),
      source_file_uf: form.sourceFileUf.trim().toUpperCase(),
      monetary_base_date: form.monetaryBaseDate,
      methodology: form.methodology,
      type_system: form.typeSystem,
      domains: this.buildDomains(form.highway, form.snv)
    }).subscribe({
      next: () => {
        // O serviço já incluiu o orçamento no projeto em cache.
        this.project.set({ ...project });
        this.showCreateBudgetForm.set(false);
        this.isSaving.set(false);
      },
      error: (error: unknown) => {
        this.saveError.set(apiErrorMessage(error));
        this.isSaving.set(false);
      }
    });
  }

  /**
   * Um trecho por SNV informado (separados por vírgula), todos
   * na mesma rodovia; sem SNV, um trecho só com a rodovia.
   */
  private buildDomains(highway: string, snv: string) {
    const snvs = snv
      .split(',')
      .map(item => item.trim())
      .filter(item => item.length > 0);

    return (snvs.length > 0 ? snvs : ['']).map(item => ({
      highway: highway.trim(),
      initial_km: null,
      final_km: null,
      snv: item
    }));
  }
}
