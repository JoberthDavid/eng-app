import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, forkJoin, map } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { NavigationContextService } from '../../core/navigation/navigation-context.service';
import { BudgetApiService } from '../../core/integrations/budget/budget-api.service';
import { Budget } from '../../models/budget.model';
import { ProjectService } from '../../services/project.service';
import { BudgetNavComponent } from './budget-nav/budget-nav.component';
import { NavLinksComponent } from './nav-links/nav-links.component';
import {
  GLOBAL_ITEMS,
  REFERENCE_ITEMS,
  allowedGroups,
  allowedItems,
  budgetIdFromUrl,
  budgetMenu,
  isReferenceUrl,
  projectIdFromUrl,
  projectItems,
  serviceIdFromUrl,
} from './sidebar-menu';

export { budgetIdFromUrl, projectIdFromUrl } from './sidebar-menu';

/** Projeto do menu: código, descrição e os orçamentos dele. */
export interface SidebarProject {
  id: string;
  code: string;
  description: string;
  budgets: { id: string; description: string }[];
}

/** Grupo "Cadastros e referências" aberto ou fechado pela pessoa. */
export const REFERENCES_STORAGE_KEY = 'eng-app-nav-referencias';

/**
 * Menu lateral: projetos e orçamentos, o projeto e o orçamento abertos
 * (lidos da URL) e as páginas gerais. Os itens vêm de sidebar-menu.ts e
 * aparecem conforme as permissões do grupo do usuário.
 */
@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, NavLinksComponent, BudgetNavComponent],
  templateUrl: './sidebar.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './sidebar.component.scss',
  host: { '[class.sidebar-host-open]': 'mobileOpen()' },
})
export class SidebarComponent {
  private readonly authService = inject(AuthService);
  private readonly projectService = inject(ProjectService);
  private readonly budgetApi = inject(BudgetApiService);
  private readonly router = inject(Router);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly navigationContext = inject(NavigationContextService);

  readonly appName = input('ENG-APP');

  readonly appSubtitle = input('Engenharia');

  /** Menu aberto no celular. */
  readonly mobileOpen = input(false);

  readonly closeRequested = output<void>();

  readonly user = this.authService.user;

  /** URL atual; muda a cada navegação concluída. */
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Orçamento aberto: mostra o menu do orçamento. */
  readonly budgetId = computed(() => budgetIdFromUrl(this.url()));

  /** Serviço da composição aberta (?servico=). */
  readonly activeServiceId = computed(() => serviceIdFromUrl(this.url()));

  private readonly urlProjectId = computed(() => projectIdFromUrl(this.url()));

  /**
   * Orçamento aberto, com serviços e composições (cache do ProjectService).
   * Relido a cada navegação: as telas alteram o cache.
   */
  readonly budget = computed<Budget | null>(() => {
    this.url();
    this.projectService.version();
    const id = this.budgetId();
    return id ? this.projectService.getBudgetById(id) : null;
  });

  /** Projeto da URL ou do orçamento aberto. */
  readonly projectId = computed(() => this.urlProjectId() ?? this.budget()?.projectId ?? null);

  readonly projectNavOpen = signal(true);

  private lastProjectNavContext = `${this.projectId() ?? ''}:${this.budgetId() ?? ''}`;

  readonly project = signal<SidebarProject | null>(null);

  /*
   * Itens liberados para o usuário. can() lê o usuário (signal), então
   * os menus se refazem quando o /me chega.
   */
  readonly globalItems = computed(() => allowedItems(GLOBAL_ITEMS, this.can));

  readonly referenceItems = computed(() => allowedItems(REFERENCE_ITEMS, this.can));

  readonly projectNavItems = computed(() => {
    const project = this.project();
    return project ? allowedItems(projectItems(project.id), this.can) : [];
  });

  /** O orçamento aberto está na lista do projeto (o menu dele vai ali dentro). */
  readonly budgetInProject = computed(() => {
    const id = this.budgetId();
    return Boolean(id && this.project()?.budgets.some((item) => item.id === id));
  });

  readonly budgetNav = computed(() => {
    const id = this.budgetId();

    if (!id || !this.can('budget-engine/consultar-orcamento')) {
      return null;
    }

    const menu = budgetMenu(id);
    return {
      id,
      overview: allowedItems([menu.overview], this.can)[0] ?? null,
      groups: allowedGroups(menu.groups, this.can),
    };
  });

  /**
   * "Cadastros e referências": a pessoa abre e fecha, e a escolha fica
   * guardada. Sem escolha guardada, começa aberto fora de um projeto.
   * Abre sozinho numa dessas telas, para o item ativo ficar visível.
   */
  readonly referencesOpen = signal(this.initialReferencesOpen());

  private readonly requestedBudgets = new Set<string>();

  constructor() {
    // Página recarregada com sessão aberta: busca grupos e permissões.
    if (this.authService.isAuthenticated() && !this.authService.user()) {
      this.authService.me().subscribe({ error: () => undefined });
    }

    effect(() => {
      const url = this.url();
      const projectId = this.projectId();
      const budgetId = this.budgetId();
      const projectContext = `${projectId ?? ''}:${budgetId ?? ''}`;
      untracked(() => {
        if (projectContext !== this.lastProjectNavContext) {
          this.lastProjectNavContext = projectContext;
          // O orçamento aberto fica dentro do projeto: o projeto abre junto.
          this.projectNavOpen.set(Boolean(projectId));
        }

        this.refreshContext(url);

        if (isReferenceUrl(url)) {
          this.referencesOpen.set(true);
        }
      });
    });

    // Projeto e orçamento abertos para o breadcrumb da barra superior.
    effect(() => {
      const project = this.project();
      const budget = this.budget();
      untracked(() => {
        this.navigationContext.project.set(
          project ? { id: project.id, code: project.code, description: project.description } : null,
        );
        this.navigationContext.budget.set(
          budget ? { id: budget.id, description: budget.description, projectId: budget.projectId || null } : null,
        );
      });
    });

    // No celular, o foco vai para o menu ao abrir (Esc fecha).
    effect(() => {
      if (this.mobileOpen()) {
        afterNextRender(
          () => this.element.nativeElement.querySelector<HTMLElement>('a[href], summary')?.focus(),
          { injector: this.injector },
        );
      }
    });
  }

  /** Menu conforme o grupo do usuário (o gateway confere de novo). */
  readonly can = (operation: string): boolean => this.authService.can(operation);

  onProjectNavToggle(event: Event): void {
    this.projectNavOpen.set((event.target as HTMLDetailsElement).open);
  }

  onReferencesToggle(event: Event): void {
    const open = (event.target as HTMLDetailsElement).open;

    if (open === this.referencesOpen()) {
      return;
    }

    this.referencesOpen.set(open);

    try {
      localStorage.setItem(REFERENCES_STORAGE_KEY, open ? '1' : '0');
    } catch {
      // Sem armazenamento, a escolha vale até recarregar a página.
    }
  }

  closeNavigation(): void {
    this.closeRequested.emit();
  }

  logout(): void {
    this.projectService.clearCache();
    const leave = () => {
      this.closeRequested.emit();
      void this.router.navigate(['/login']);
    };

    this.authService.logout().subscribe({
      next: leave,
      error: () => {
        this.authService.clearSession();
        leave();
      },
    });
  }

  private initialReferencesOpen(): boolean {
    try {
      const saved = localStorage.getItem(REFERENCES_STORAGE_KEY);

      if (saved === '1' || saved === '0') {
        return saved === '1';
      }
    } catch {
      // Segue com o padrão.
    }

    const url = this.router.url;
    return !budgetIdFromUrl(url) && !projectIdFromUrl(url);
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
      this.projectService.loadBudget(budgetId).subscribe({
        next: () => this.loadProject(),
        error: () => undefined,
      });
    }

    const projectId = this.projectId();

    if (projectId && (this.project()?.id !== projectId || projectIdFromUrl(url) === projectId)) {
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
    }).subscribe({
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
}
