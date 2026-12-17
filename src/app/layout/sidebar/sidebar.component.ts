import {
  Component,
  DestroyRef,
  EventEmitter,
  HostBinding,
  Input,
  Output,
  computed,
  inject,
  signal,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import {
  IsActiveMatchOptions,
  NavigationEnd,
  RouterLink,
  RouterLinkActive,
  Router,
} from '@angular/router';

import { filter, forkJoin } from 'rxjs';

import { ProjectService } from '../../services/project.service';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { Budget, ServiceItem } from '../../models/budget.model';

import { AsyncPipe } from '@angular/common';

import { CompositionTreeComponent } from '../../components/composition-tree/composition-tree.component';

import { CompositionTreeNode } from '../../models/composition-tree.model';

import { CompositionNavigationService } from '../../services/composition-navigation.service';

import { AuthService } from '../../core/auth/auth.service';
import { refreshView } from '../../core/view/refresh-view';

/**
 * Orçamento aberto na URL: /orcamentos/:id/... ou ?orcamento=:id (NER,
 * cotações e materiais asfálticos). Sem orçamento, o menu do orçamento some.
 */
export function budgetIdFromUrl(url: string): string | null {
  const [path, query = ''] = url.split('#')[0].split('?');
  const inPath = /^\/orcamentos\/(\d+)(?:\/|$)/.exec(path);

  if (inPath) {
    return inPath[1];
  }

  const inQuery = new URLSearchParams(query).get('orcamento');

  return inQuery && /^\d+$/.test(inQuery) ? inQuery : null;
}

/** Projeto aberto na URL: /projetos/:id/... */
export function projectIdFromUrl(url: string): string | null {
  const match = /^\/projetos\/(\d+)(?:\/|\?|#|$)/.exec(url);
  return match ? match[1] : null;
}

/** Serviço de onde a composição foi aberta (?servico=). */
function serviceIdFromUrl(url: string): string | null {
  const query = url.split('#')[0].split('?')[1] ?? '';
  return new URLSearchParams(query).get('servico');
}

/** Projeto do menu: código, descrição e os orçamentos dele. */
export interface SidebarProject {
  id: string;
  code: string;
  description: string;
  budgets: { id: string; description: string }[];
}

/** Link ativo só na tela exata; query e fragmento não contam. */
const SAME_PAGE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, CompositionTreeComponent, AsyncPipe],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly compositionNavigationService = inject(
    CompositionNavigationService,
  );

  private readonly authService = inject(AuthService);
  private readonly projectService = inject(ProjectService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly budgetApi = inject(BudgetApiService);

  /** Orçamento aberto: mostra o menu do orçamento. */
  readonly budgetId = signal<string | null>(budgetIdFromUrl(this.router.url));

  /** Projeto aberto pela URL (/projetos/:id). */
  private readonly urlProjectId = signal<string | null>(
    projectIdFromUrl(this.router.url),
  );

  /** Serviço da composição aberta (?servico=): fica expandido. */
  readonly activeServiceId = signal<string | null>(
    serviceIdFromUrl(this.router.url),
  );

  /** Muda a cada navegação: relê o orçamento do cache. */
  private readonly navigationTick = signal(0);

  readonly samePage = SAME_PAGE;

  /** Orçamento aberto, com serviços e composições (cache do ProjectService). */
  readonly budget = computed<Budget | null>(() => {
    this.navigationTick();
    this.projectService.version();
    const id = this.budgetId();
    return id ? this.projectService.getBudgetById(id) : null;
  });

  /** Projeto da URL ou do orçamento aberto. */
  readonly projectId = computed(
    () => this.urlProjectId() ?? this.budget()?.projectId ?? null,
  );

  readonly project = signal<SidebarProject | null>(null);

  private readonly requestedBudgets = new Set<string>();

  constructor() {
    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .pipe(refreshView(this.cdr))
      .subscribe((event) => {
        const url = (event as NavigationEnd).urlAfterRedirects;
        this.budgetId.set(budgetIdFromUrl(url));
        this.urlProjectId.set(projectIdFromUrl(url));
        this.activeServiceId.set(serviceIdFromUrl(url));
        this.navigationTick.update((value) => value + 1);
        this.refreshContext(url);
      });

    this.destroyRef.onDestroy(() => subscription.unsubscribe());

    // Página recarregada com sessão aberta: busca grupos e permissões.
    if (this.authService.isAuthenticated() && !this.authService.user()) {
      this.authService.me().pipe(refreshView(this.cdr)).subscribe({ error: () => undefined });
    }

    this.refreshContext(this.router.url);
  }

  /**
   * Carrega o que o menu mostra: o orçamento (se ainda não está no cache) e
   * o projeto com a lista dos orçamentos. Na tela do projeto a lista é
   * relida, para aparecerem os orçamentos recém-criados.
   */
  private refreshContext(url: string): void {
    if (!this.authService.isAuthenticated()) {
      return;
    }

    const budgetId = this.budgetId();

    if (
      budgetId &&
      !this.projectService.getBudgetById(budgetId) &&
      !this.requestedBudgets.has(budgetId)
    ) {
      this.requestedBudgets.add(budgetId);
      this.projectService.loadBudget(budgetId).pipe(refreshView(this.cdr)).subscribe({
        next: () => this.loadProject(),
        error: () => undefined,
      });
    }

    const projectId = this.projectId();
    if (
      projectId &&
      (this.project()?.id !== projectId || projectIdFromUrl(url) === projectId)
    ) {
      this.loadProject();
    } else if (!projectId) {
      this.project.set(null);
    }
  }

  private loadProject(): void {
    const projectId = this.projectId();
    if (!projectId) {
      return;
    }
    forkJoin({
      project: this.budgetApi.getProject(Number(projectId)),
      budgets: this.budgetApi.listBudgets(Number(projectId)),
    }).pipe(refreshView(this.cdr)).subscribe({
      next: ({ project, budgets }) => {
        if (this.projectId() !== projectId) {
          return;
        }
        this.project.set({
          id: String(project.id),
          code: project.code,
          description: project.description,
          budgets: budgets.map((item) => ({
            id: String(item.id),
            description: item.description,
          })),
        });
      },
      error: () => this.project.set(null),
    });
  }

  /** Serviço aberto no menu: o da composição aberta. */
  isServiceOpen(service: ServiceItem): boolean {
    return !!service.id && service.id === this.activeServiceId();
  }

  compositionLabel(code: string, description: string | undefined): string {
    return description && description !== code
      ? `${code} — ${description}`
      : code;
  }

  readonly compositionTree = this.compositionNavigationService.activeTree;

  readonly selectedNode = this.compositionNavigationService.selectedNode;

  @Input()
  appName = 'ENG-APP';

  @Input()
  appSubtitle = 'Engenharia';

  @Input()
  mobileOpen = false;

  @Output()
  closeRequested = new EventEmitter<void>();

  readonly currentUser$ = this.authService.currentUser$;

  /** Menu conforme o grupo do usuário (o gateway confere de novo). */
  can(operation: string): boolean {
    return this.authService.can(operation);
  }

  @HostBinding('class.sidebar-host-open')
  get hostOpen(): boolean {
    return this.mobileOpen;
  }

  get selectedCompositionCode(): string | null {
    const node = this.selectedNode();

    if (!node) {
      return null;
    }

    return node.composition.code;
  }

  onCompositionSelected(node: CompositionTreeNode): void {
    this.compositionNavigationService.selectNode(node);
    this.closeRequested.emit();
  }

  closeNavigation(): void {
    this.closeRequested.emit();
  }

  logout(): void {
    this.projectService.clearCache();
    this.authService.logout().pipe(refreshView(this.cdr)).subscribe({
      next: () => {
        this.closeRequested.emit();
        void this.router.navigate(['/login']);
      },
      error: () => {
        this.authService.clearSession();
        this.closeRequested.emit();
        void this.router.navigate(['/login']);
      },
    });
  }
}
