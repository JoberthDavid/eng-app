import {
  Component,
  DestroyRef,
  inject,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
} from '@angular/core';

import { NavigationEnd, Router, RouterOutlet } from '@angular/router';

import { filter } from 'rxjs';

import { ConfirmDialogComponent } from './core/dialog/confirm-dialog.component';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { refreshView } from './core/view/refresh-view';

type ThemePreference = 'light' | 'dark' | 'system';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SidebarComponent, ConfirmDialogComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private readonly cdr = inject(ChangeDetectorRef);

  appName = 'ENG-APP';
  appSubtitle = 'Engenharia';
  currentSection = 'Projetos';

  mobileNavigationOpen = false;
  themePreference: ThemePreference = 'system';

  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly mediaQuery =
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  private readonly onSystemThemeChange = (): void => {
    if (this.themePreference === 'system') {
      this.applyTheme();
    }
  };

  themeMenuOpen = false;

  constructor() {
    this.loadThemePreference();
    this.applyTheme();

    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .pipe(refreshView(this.cdr))
      .subscribe(() => {
        this.currentSection = this.getSectionFromRoute(this.router.url);

        this.closeMobileNavigation();
      });

    this.destroyRef.onDestroy(() => {
      subscription.unsubscribe();
      this.mediaQuery?.removeEventListener('change', this.onSystemThemeChange);
    });

    this.mediaQuery?.addEventListener('change', this.onSystemThemeChange);

    this.currentSection = this.getSectionFromRoute(this.router.url);
  }

  get isAuthenticationPage(): boolean {
    return (
      this.router.url.startsWith('/login') ||
      this.router.url.startsWith('/2fa') ||
      this.router.url.startsWith('/convite') ||
      this.router.url.startsWith('/esqueci-senha') ||
      this.router.url.startsWith('/redefinir-senha')
    );
  }

  get themeLabel(): string {
    switch (this.themePreference) {
      case 'light':
        return 'Tema claro';
      case 'dark':
        return 'Tema escuro';
      default:
        return 'Tema do sistema';
    }
  }

  setTheme(preference: ThemePreference): void {
    this.themePreference = preference;

    try {
      localStorage.setItem('eng-app-theme', preference);
    } catch {
      // A aplicação continua funcional se o armazenamento
      // estiver indisponível no navegador.
    }

    this.applyTheme();
  }

  toggleThemeMenu(): void {
    this.themeMenuOpen = !this.themeMenuOpen;
  }

  closeThemeMenu(): void {
    this.themeMenuOpen = false;
  }

  selectTheme(preference: ThemePreference): void {
    this.setTheme(preference);
    this.closeThemeMenu();
  }

  toggleMobileNavigation(): void {
    this.mobileNavigationOpen = !this.mobileNavigationOpen;
  }

  closeMobileNavigation(): void {
    this.mobileNavigationOpen = false;
  }

  onNavigationKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.closeMobileNavigation();
      this.closeThemeMenu();
    }
  }

  private loadThemePreference(): void {
    try {
      const saved = localStorage.getItem('eng-app-theme');

      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        this.themePreference = saved;
      }
    } catch {
      this.themePreference = 'system';
    }
  }

  private applyTheme(): void {
    if (typeof document === 'undefined') {
      return;
    }

    document.documentElement.setAttribute('data-theme', this.themePreference);
  }

  private getSectionFromRoute(url: string): string {
    /*
     * Rotas de um orçamento: /orcamentos/:id/<seção>.
     * Verificadas antes de /orcamentos.
     */
    const budgetSections: Array<[string, string]> = [
      ['/composicoes/', 'Composições'],
      ['/curva-abc', 'Curva ABC'],
      ['/cronograma', 'Cronograma'],
      ['/bdi', 'BDI'],
      ['/comentarios', 'Comentários'],
      ['/transportes', 'Transportes'],
      ['/mobilizacao', 'Mobilização de equipamentos'],
      ['/fit', 'FIT'],
      ['/materiais-asfalticos', 'Materiais asfálticos'],
      ['/planos-trabalho', 'Planos de trabalho'],
      ['/valores-insumo', 'Valores de insumo'],
      ['/estruturas-composicao', 'Estruturas de composição'],
    ];

    if (url.startsWith('/orcamentos')) {
      const section = budgetSections.find(([segment]) => url.includes(segment));

      return section ? section[1] : 'Orçamentos';
    }

    const sections: Array<[string, string]> = [
      ['/bdi', 'BDI'],
      ['/projetos', 'Projetos'],
      ['/cotacao-materiais', 'Cotação de materiais'],
      ['/materiais-asfalticos', 'Materiais asfálticos'],
      ['/materiais', 'Materiais'],
      ['/ocorrencias', 'Mapa de ocorrências'],
      ['/ner', 'NER'],
      ['/equipes', 'Equipes'],
    ];

    const section = sections.find(([prefix]) => url.startsWith(prefix));

    return section ? section[1] : 'Projetos';
  }
}
