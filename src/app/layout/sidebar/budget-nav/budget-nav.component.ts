import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';

import { Budget, ServiceItem } from '../../../models/budget.model';
import { NavLinksComponent } from '../nav-links/nav-links.component';
import { MATCH_PAGE, MATCH_PAGE_WITH_QUERY, NavGroup, NavItem } from '../sidebar-menu';

/** Chave do serviço na árvore (o id; o código antes de gravar). */
/**
 * Serviços na ordem das telas do orçamento e do plano de trabalho: grupo a
 * grupo, na ordem dos grupos, e os sem grupo (ou de grupo desconhecido)
 * por último. Dentro do grupo, a ordem do budget-engine.
 */
export function servicesInBudgetOrder(budget: Budget): ServiceItem[] {
  const services = budget.services ?? [];
  const groups = budget.serviceGroups ?? [];
  const known = new Set(groups.map((group) => group.id));
  return [
    ...groups.flatMap((group) => services.filter((service) => service.groupId === group.id)),
    ...services.filter((service) => !service.groupId || !known.has(service.groupId)),
  ];
}

export function serviceKey(service: ServiceItem): string {
  return service.id ?? `codigo:${service.code}`;
}

/**
 * Menu do orçamento aberto: serviços com as composições de cada um e os
 * grupos de telas do orçamento.
 */
@Component({
  selector: 'app-budget-nav',
  imports: [RouterLink, RouterLinkActive, NavLinksComponent],
  templateUrl: './budget-nav.component.html',
  styleUrl: './budget-nav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BudgetNavComponent {
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  readonly budgetId = input.required<string>();

  /** Orçamento do cache; null enquanto carrega. */
  readonly budget = input<Budget | null>(null);

  /** Link dos serviços (null sem permissão). */
  readonly overview = input<NavItem | null>(null);

  readonly groups = input<readonly NavGroup[]>([]);

  /** Serviço da composição aberta (?servico=): abre sozinho. */
  readonly activeServiceId = input<string | null>(null);

  /** Dentro do projeto, logo abaixo do link do orçamento: sem repetir o nome. */
  readonly nested = input(false);

  readonly navigate = output<void>();

  readonly compositionMatch = MATCH_PAGE_WITH_QUERY;

  readonly servicesInOrder = servicesInBudgetOrder;

  readonly title = computed(() => this.budget()?.description || `Orçamento ${this.budgetId()}`);

  private readonly currentGroup = computed(() => {
    this.url();
    return this.groups().find(
      (group) => group.label && group.items.some((item) => this.isActive(item)),
    )?.label ?? null;
  });

  private readonly openGroup = signal<string | null>(null);

  /**
   * Serviços abertos na árvore. É estado do componente, não uma ligação
   * direta com [open]: o que a pessoa abriu ou fechou não se desfaz a cada
   * navegação.
   */
  private readonly openServices = signal<ReadonlySet<string>>(new Set());

  readonly serviceKey = serviceKey;

  constructor() {
    effect(() => {
      const current = this.currentGroup();
      untracked(() => this.openGroup.set(current));
    });

    effect(() => {
      const active = this.activeServiceId();

      if (active) {
        untracked(() => this.setOpen(active, true));
      }
    });
  }

  isGroupOpen(group: NavGroup): boolean {
    return group.label !== null && this.openGroup() === group.label;
  }

  isCurrentGroup(group: NavGroup): boolean {
    return group.label !== null && this.currentGroup() === group.label;
  }

  onGroupToggle(group: NavGroup, event: Event): void {
    if (group.label === null) {
      return;
    }

    const open = (event.target as HTMLDetailsElement).open;
    this.openGroup.set(open ? group.label : null);
  }

  isOpen(service: ServiceItem): boolean {
    return this.openServices().has(serviceKey(service));
  }

  onToggle(service: ServiceItem, event: Event): void {
    this.setOpen(serviceKey(service), (event.target as HTMLDetailsElement).open);
  }

  compositionLabel(code: string, description: string | undefined): string {
    return description && description !== code ? `${code} — ${description}` : code;
  }

  private isActive(item: NavItem): boolean {
    const commands = typeof item.link === 'string' ? [item.link] : [...item.link];
    const tree = this.router.createUrlTree(commands, {
      queryParams: item.queryParams ?? null,
    });

    return this.router.isActive(tree, item.match ?? MATCH_PAGE);
  }

  private setOpen(key: string, open: boolean): void {
    if (this.openServices().has(key) === open) {
      return;
    }

    this.openServices.update((current) => {
      const next = new Set(current);

      if (open) {
        next.add(key);
      } else {
        next.delete(key);
      }

      return next;
    });
  }
}
