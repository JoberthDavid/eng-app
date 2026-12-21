import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';

import { NavigationContextService } from '../../core/navigation/navigation-context.service';
import { breadcrumbTrail } from './breadcrumb-trail';

/**
 * Onde a pessoa está: Projetos › Projeto › Orçamento › Tela. Fica na barra
 * superior e substitui os botões "← Projeto" / "← Orçamento" das telas.
 * No celular mostra só os dois últimos níveis.
 */
@Component({
  selector: 'app-breadcrumb',
  imports: [RouterLink],
  templateUrl: './breadcrumb.component.html',
  styleUrl: './breadcrumb.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbComponent {
  private readonly router = inject(Router);

  private readonly context = inject(NavigationContextService);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly crumbs = computed(() =>
    breadcrumbTrail(this.url(), { project: this.context.project(), budget: this.context.budget() }),
  );
}
