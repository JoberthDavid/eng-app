import {
  Component,
  OnInit,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

import { apiErrorMessage } from '../../core/api/api-error';
import { AuthService } from '../../core/auth/auth.service';
import {
  ApiBudgetComment,
  ApiCommentStatus,
} from '../../core/integrations/budget/budget-api.models';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { Budget } from '../../models/budget.model';
import { ProjectService } from '../../services/project.service';
import { refreshView } from '../../core/view/refresh-view';

export const COMMENT_STATUS_LABELS: Record<ApiCommentStatus, string> = {
  OPEN: 'Aberto',
  ACCEPTED: 'Aceito',
  REJECTED: 'Recusado',
};

/**
 * Comentários de revisão do orçamento (orcamentos/:budgetId/comentarios).
 * O revisor comenta, no orçamento ou num serviço; o orçamentista aceita ou
 * recusa, com uma resposta. O que cada um vê vem das permissões do grupo.
 */
@Component({
  selector: 'app-budget-comments-page',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './budget-comments-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './budget-comments-page.component.scss',
})
export class BudgetCommentsPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly route = inject(ActivatedRoute);

  private readonly api = inject(BudgetApiService);

  private readonly projectService = inject(ProjectService);

  private readonly auth = inject(AuthService);

  readonly budgetId = this.route.snapshot.paramMap.get('budgetId') ?? '';

  readonly statusLabels = COMMENT_STATUS_LABELS;

  readonly comments = signal<ApiBudgetComment[]>([]);

  readonly filter = signal<'ALL' | ApiCommentStatus>('OPEN');
  readonly filterOptions: { value: 'ALL' | ApiCommentStatus; label: string }[] =
    [
      { value: 'OPEN', label: COMMENT_STATUS_LABELS.OPEN },
      { value: 'ACCEPTED', label: COMMENT_STATUS_LABELS.ACCEPTED },
      { value: 'REJECTED', label: COMMENT_STATUS_LABELS.REJECTED },
      { value: 'ALL', label: 'Todos' },
    ];

  readonly visible = computed(() => {
    const wanted = this.filter();
    return wanted === 'ALL'
      ? this.comments()
      : this.comments().filter((item) => item.status === wanted);
  });

  readonly openCount = computed(
    () => this.comments().filter((item) => item.status === 'OPEN').length,
  );

  budget: Budget | null = null;

  loading = true;

  error = '';

  saving = false;

  /** Novo comentário. */
  text = '';

  serviceId = '';

  /** Resposta em edição, por comentário. */
  responses: Record<number, string> = {};

  /** Sem /me ainda (ou nos testes), mostra; o gateway confere de novo. */
  get canComment(): boolean {
    return (
      !this.auth.user() ||
      this.auth.can('budget-engine/criar-comentario-orcamento')
    );
  }

  get canResolve(): boolean {
    return (
      !this.auth.user() ||
      this.auth.can('budget-engine/responder-comentario-orcamento')
    );
  }

  ngOnInit(): void {
    this.projectService.loadBudget(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => (this.budget = budget),
      error: () => undefined,
    });
    this.api.listComments(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (comments) => {
        this.comments.set(comments);
        this.loading = false;
      },
      error: (error) => {
        this.loading = false;
        this.error = apiErrorMessage(error);
      },
    });
  }

  add(): void {
    const text = this.text.trim();
    if (!text) {
      return;
    }
    this.run(
      this.api.createComment(this.budgetId, {
        text,
        service_id: this.serviceId ? Number(this.serviceId) : null,
      }),
      (comment) => {
        this.comments.update((list) => [comment, ...list]);
        this.text = '';
        this.serviceId = '';
        this.filter.set('OPEN');
      },
    );
  }

  resolve(comment: ApiBudgetComment, status: ApiCommentStatus): void {
    const response = this.responses[comment.id];
    this.run(
      this.api.resolveComment(this.budgetId, comment.id, status, response),
      (updated) => {
        this.comments.update((list) =>
          list.map((item) => (item.id === updated.id ? updated : item)),
        );
        delete this.responses[comment.id];
      },
    );
  }

  private run<T>(request: Observable<T>, done: (value: T) => void): void {
    this.saving = true;
    this.error = '';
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
