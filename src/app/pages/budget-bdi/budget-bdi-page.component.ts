import {
  Component,
  OnInit,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { apiErrorMessage } from '../../core/api/api-error';
import { Bdi, BdiResult } from '../../models/bdi.model';
import { Budget, BudgetBdi } from '../../models/budget.model';
import { BdiService } from '../../services/bdi.service';
import { ProjectService } from '../../services/project.service';
import { AuthService } from '../../core/auth/auth.service';
import { refreshView } from '../../core/view/refresh-view';
import { IconComponent } from '../../components/icon/icon.component';

/**
 * BDIs do orçamento (orcamentos/:budgetId/bdi, item BDI do menu lateral):
 * vincular um BDI cadastrado, criar um novo (tela de BDI, que volta para cá
 * com ?bdi=<id> e é vinculado aqui), editar e desvincular.
 */
@Component({
  selector: 'app-budget-bdi-page',
  imports: [IconComponent, NgTemplateOutlet, RouterLink, ReactiveFormsModule],
  templateUrl: './budget-bdi-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './budget-bdi-page.component.scss',
})
export class BudgetBdiPageComponent implements OnInit {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly route = inject(ActivatedRoute);

  private readonly router = inject(Router);

  private readonly projectService = inject(ProjectService);

  private readonly bdiService = inject(BdiService);

  private readonly auth = inject(AuthService);

  readonly budgetId: string | null =
    this.route.snapshot.paramMap.get('budgetId');

  budget: Budget | null = null;

  loading = true;

  loadError = '';

  /** BDIs cadastrados (tela de BDI), para vincular ao orçamento. */
  bdiCatalog: Bdi[] = [];

  isSavingBdi = false;

  bdiError: string | null = null;

  /** Aviso exibido ao voltar da tela de BDI com um BDI recém-criado. */
  bdiNotice: string | null = null;

  readonly bdiToLink = new FormControl<number | null>(null);

  ngOnInit(): void {
    if (!this.budgetId) {
      this.loading = false;
      this.loadError = 'Orçamento não informado.';
      return;
    }

    this.projectService.loadBudget(this.budgetId).pipe(refreshView(this.cdr)).subscribe({
      next: (budget) => {
        this.budget = budget;
        this.loading = false;
        this.loadBdiCatalog();
        this.linkBdiCreatedOnBdiPage();
      },
      error: (error: unknown) => {
        this.loading = false;
        this.loadError = apiErrorMessage(error);
      },
    });
  }

  get isFinalized(): boolean {
    return this.budget?.status === 'FINALIZED';
  }

  /** BDI completo já retornado pelo catálogo, incluindo parcelas e memória calculada. */
  bdiDetails(link: BudgetBdi): Bdi | undefined {
    return this.bdiCatalog.find(bdi => bdi.id === link.bdiId);
  }

  calculatedQuota(detail: Bdi, quotaId: number): BdiResult['quotas'][number] | undefined {
    return detail.result?.quotas.find(item => item.id === quotaId);
  }

  formatPercent(value: string | number | null | undefined): string {
    if (value === null || value === undefined || value === '') {
      return '—';
    }
    const amount = Number(value);
    return Number.isFinite(amount)
      ? amount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) + ' %'
      : '—';
  }

  bdiBaseLabel(base: 'CD' | 'PV'): string {
    return base === 'CD' ? 'Custo direto' : 'Preço de venda';
  }

  /** Vincular e desvincular: orçamento não finalizado e grupo com permissão (o Revisor só lê). */
  get canEdit(): boolean {
    return (
      !this.isFinalized &&
      this.auth.allows('budget-engine/vincular-bdi-orcamento')
    );
  }

  /** BDI escolhido na caixa de vincular (ainda não vinculado), para conferir a memória. */
  get selectedBdi(): Bdi | undefined {
    const id = this.bdiToLink.value;
    return id === null ? undefined : this.bdiCatalog.find((bdi) => bdi.id === id);
  }

  /** BDIs cadastrados que ainda não estão no orçamento. */
  get unlinkedBdis(): Bdi[] {
    const linked = new Set(this.budget?.bdis.map((link) => link.bdiId) ?? []);
    return this.bdiCatalog.filter((bdi) => !linked.has(bdi.id));
  }

  private loadBdiCatalog(): void {
    this.bdiService.getBdis().pipe(refreshView(this.cdr)).subscribe({
      next: (bdis) => {
        this.bdiCatalog = bdis;
      },
      error: (error: unknown) => {
        this.bdiError =
          'Não foi possível carregar os BDIs cadastrados: ' +
          apiErrorMessage(error);
      },
    });
  }

  /**
   * Volta da tela de BDI (`?bdi=<id>`) após criar um BDI a partir deste
   * orçamento: vincula-o automaticamente e limpa a URL.
   */
  private linkBdiCreatedOnBdiPage(): void {
    const budget = this.budget;
    const createdBdiId = Number(this.route.snapshot.queryParamMap.get('bdi'));

    if (!budget || !createdBdiId) {
      return;
    }

    // Remove o ?bdi= da URL para não revincular ao recarregar a página.
    this.router.navigate(['/orcamentos', budget.id, 'bdi'], {
      replaceUrl: true,
    });

    if (
      !this.canEdit ||
      budget.bdis.some((link) => link.bdiId === createdBdiId)
    ) {
      return;
    }

    this.isSavingBdi = true;
    this.bdiError = null;

    this.projectService.linkBdiToBudget(budget.id, createdBdiId).pipe(refreshView(this.cdr)).subscribe({
      next: (link) => {
        this.bdiNotice = `BDI "${link.name}" criado e vinculado ao orçamento.`;
        this.isSavingBdi = false;
      },
      error: (error: unknown) => {
        this.bdiError =
          'BDI criado, mas não foi possível vinculá-lo ao orçamento: ' +
          apiErrorMessage(error);
        this.isSavingBdi = false;
      },
    });
  }

  linkBdi(): void {
    const budget = this.budget;
    const bdiId = this.bdiToLink.value;

    if (!budget || bdiId === null || this.isSavingBdi) {
      return;
    }

    this.isSavingBdi = true;
    this.bdiError = null;
    this.bdiNotice = null;

    this.projectService.linkBdiToBudget(budget.id, Number(bdiId)).pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        this.bdiToLink.setValue(null);
        this.isSavingBdi = false;
      },
      error: (error: unknown) => {
        this.bdiError = apiErrorMessage(error);
        this.isSavingBdi = false;
      },
    });
  }

  unlinkBdi(link: BudgetBdi): void {
    const budget = this.budget;

    if (!budget || this.isSavingBdi) {
      return;
    }

    this.isSavingBdi = true;
    this.bdiError = null;
    this.bdiNotice = null;

    this.projectService.unlinkBdiFromBudget(budget.id, link.id).pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        this.isSavingBdi = false;
      },
      error: (error: unknown) => {
        this.bdiError = apiErrorMessage(error);
        this.isSavingBdi = false;
      },
    });
  }
}
