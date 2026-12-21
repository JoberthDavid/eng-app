import { ChangeDetectionStrategy, Component, booleanAttribute, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { MATCH_PAGE, NavItem } from '../sidebar-menu';

/** Lista de links do menu lateral, a partir da configuração dos itens. */
@Component({
  selector: 'app-nav-links',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './nav-links.component.html',
  styleUrl: './nav-links.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
})
export class NavLinksComponent {
  readonly items = input.required<readonly NavItem[]>();

  /** Itens menores (projeto e orçamento). */
  readonly compact = input(false, { transform: booleanAttribute });

  /** Clique num link: no celular, o menu fecha. */
  readonly navigate = output<void>();

  readonly defaultMatch = MATCH_PAGE;
}
