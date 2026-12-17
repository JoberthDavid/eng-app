
import {
  Component,
  DestroyRef,
  EventEmitter,
  HostBinding,
  Input,
  Output,
  inject,
  signal
} from '@angular/core';

import {
  IsActiveMatchOptions,
  NavigationEnd,
  RouterLink,
  RouterLinkActive,
  Router
} from '@angular/router';

import {
  filter
} from 'rxjs';

import { ProjectService } from '../../services/project.service';

import {
  AsyncPipe
} from '@angular/common';

import {
  CompositionTreeComponent
} from '../../components/composition-tree/composition-tree.component';

import {
  CompositionTreeNode
} from '../../models/composition-tree.model';

import {
  CompositionNavigationService
} from '../../services/composition-navigation.service';

import {
  AuthService
} from '../../core/auth/auth.service';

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

/** Link ativo só na tela exata; query e fragmento não contam. */
const SAME_PAGE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored'
};

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    CompositionTreeComponent,
    AsyncPipe
  ],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.scss'
})
export class SidebarComponent {
  private readonly compositionNavigationService =
    inject(CompositionNavigationService);

  private readonly authService = inject(AuthService);
  private readonly projectService = inject(ProjectService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Orçamento aberto: mostra o menu do orçamento. */
  readonly budgetId = signal<string | null>(budgetIdFromUrl(this.router.url));

  readonly samePage = SAME_PAGE;

  constructor() {
    const subscription = this.router.events
      .pipe(filter(event => event instanceof NavigationEnd))
      .subscribe(event => this.budgetId.set(budgetIdFromUrl((event as NavigationEnd).urlAfterRedirects)));

    this.destroyRef.onDestroy(() => subscription.unsubscribe());

    // Página recarregada com sessão aberta: busca grupos e permissões.
    if (this.authService.isAuthenticated() && !this.authService.user()) {
      this.authService.me().subscribe({ error: () => undefined });
    }
  }

  readonly compositionTree =
    this.compositionNavigationService.activeTree;

  readonly selectedNode =
    this.compositionNavigationService.selectedNode;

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
    this.authService.logout().subscribe({
      next: () => {
        this.closeRequested.emit();
        void this.router.navigate(['/login']);
      },
      error: () => {
        this.authService.clearSession();
        this.closeRequested.emit();
        void this.router.navigate(['/login']);
      }
    });
  }
}
