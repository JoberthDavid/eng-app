import { provideHttpClient, withXhr } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { REFERENCES_STORAGE_KEY, SidebarComponent } from './sidebar.component';
import {
  GLOBAL_ITEMS,
  allowedGroups,
  allowedItems,
  budgetIdFromUrl,
  budgetMenu,
  isReferenceUrl,
  projectIdFromUrl,
} from './sidebar-menu';
import { ProjectService } from '../../services/project.service';
import { Budget } from '../../models/budget.model';
import { AuthService } from '../../core/auth/auth.service';

/** Orçamento 12 com a mesma composição em dois serviços. */
const budget = {
  id: '12',
  projectId: '3',
  description: 'Conserva BR-060',
  services: [
    {
      id: '5',
      code: 'S1',
      description: 'Roçada',
      unit: 'm²',
      quantity: 10,
      compositions: [
        { id: '9', code: '4011209', description: 'Roçada manual', quantity: 10 },
        { id: '10', code: '4011210', description: 'Capina manual', quantity: 1 },
      ],
    },
    {
      id: '6',
      code: 'S2',
      description: 'Capina',
      unit: 'm²',
      quantity: 5,
      compositions: [{ id: '11', code: '4011209', description: 'Roçada manual', quantity: 2 }],
    },
    {
      id: '7',
      code: 'S3',
      description: 'Vazio',
      unit: 'm²',
      quantity: 1,
      compositions: [],
    },
  ],
} as unknown as Budget;

const ALL = (): boolean => true;

async function render(
  options: { can?: (operation: string) => boolean; url?: string; authenticated?: boolean } = {},
): Promise<{ fixture: ComponentFixture<SidebarComponent>; element: HTMLElement; router: Router }> {
  await TestBed.configureTestingModule({
    imports: [SidebarComponent],
    providers: [
      provideRouter([{ path: '**', children: [] }]),
      provideHttpClient(withXhr()),
      {
        provide: AuthService,
        useValue: {
          user: signal({ email: 'pessoa@exemplo.test' }),
          can: options.can ?? ALL,
          isAuthenticated: () => options.authenticated ?? false,
          me: () => of(null),
          logout: () => of({}),
          clearSession: () => undefined,
        },
      },
    ],
  }).compileComponents();

  spyOn(TestBed.inject(ProjectService), 'getBudgetById').and.callFake((id: string) =>
    id === '12' ? budget : null,
  );

  const router = TestBed.inject(Router);
  if (options.url) {
    await router.navigateByUrl(options.url);
  }

  const fixture = TestBed.createComponent(SidebarComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, element: fixture.nativeElement as HTMLElement, router };
}

async function go(fixture: ComponentFixture<SidebarComponent>, router: Router, url: string) {
  await router.navigateByUrl(url);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

const texts = (element: HTMLElement, selector: string) =>
  Array.from(element.querySelectorAll(selector)).map((item) =>
    item.textContent?.replace(/\s+/g, ' ').trim(),
  );

const active = (element: HTMLElement) =>
  Array.from(element.querySelectorAll('a.active')).map(
    (link) => link.getAttribute('data-testid') ?? link.getAttribute('href'),
  );

describe('sidebar-menu', () => {
  it('acha o orçamento no caminho ou em ?orcamento=', () => {
    expect(budgetIdFromUrl('/orcamentos/12')).toBe('12');
    expect(budgetIdFromUrl('/orcamentos/12/curva-abc')).toBe('12');
    expect(budgetIdFromUrl('/orcamentos/12#bdi')).toBe('12');
    expect(budgetIdFromUrl('/cotacao-materiais?orcamento=7')).toBe('7');
    expect(budgetIdFromUrl('/orcamentos')).toBeNull();
    expect(budgetIdFromUrl('/projetos/3')).toBeNull();
    expect(budgetIdFromUrl('/cotacao-materiais?orcamento=abc')).toBeNull();
  });

  it('acha o projeto no caminho', () => {
    expect(projectIdFromUrl('/projetos/3')).toBe('3');
    expect(projectIdFromUrl('/projetos/3/equipe')).toBe('3');
    expect(projectIdFromUrl('/projetos')).toBeNull();
    expect(projectIdFromUrl('/orcamentos/3')).toBeNull();
  });

  it('reconhece as telas das páginas gerais', () => {
    expect(isReferenceUrl('/itens-proprios')).toBeTrue();
    expect(isReferenceUrl('/materiais')).toBeFalse();
    expect(isReferenceUrl('/bdi/4?orcamento=1')).toBeTrue();
    expect(isReferenceUrl('/orcamentos/1/bdi')).toBeFalse();
    expect(isReferenceUrl('/materiais-asfalticos')).toBeFalse();
  });

  it('filtra os itens pela permissão e tira grupos vazios', () => {
    const can = (operation: string) => operation === 'budget-engine/consultar-cronograma';

    expect(allowedItems(GLOBAL_ITEMS, can)).toEqual([]);
    expect(allowedGroups(budgetMenu('1').groups, can).map((group) => group.label)).toEqual([
      'Análises',
    ]);
  });
});

describe('SidebarComponent', () => {
  beforeEach(() => localStorage.removeItem(REFERENCES_STORAGE_KEY));
  afterEach(() => localStorage.removeItem(REFERENCES_STORAGE_KEY));

  it('mostra o menu do orçamento em grupos, só com o permitido', async () => {
    const { element } = await render({
      url: '/orcamentos/12',
      can: (operation) => operation !== 'budget-engine/consultar-materiais-asfalticos',
    });

    expect(texts(element, '[data-testid="budget-nav-title"]')).toEqual(['Conserva BR-060']);
    expect(texts(element, '.budget-navigation .navigation-subtitle')).toEqual([
      'Preços',
      'Logística',
      'Análises',
      'Revisão',
    ]);
    expect(texts(element, '.budget-navigation app-nav-links a')).toEqual([
      'Plano de trabalho',
      'Serviços e composições',
      'BDI do orçamento',
      'NER do orçamento',
      'Cotações',
      'Valores de insumo',
      'FIT',
      'Transportes',
      'Mobilização',
      'Instalação de canteiro',
      'Administração local',
      'Cronograma',
      'Curva ABC',
      'Relatórios (XLSX)',
      'Comentários',
    ]);
    const href = (id: string) =>
      element.querySelector(`[data-testid="${id}"]`)?.getAttribute('href');
    expect(href('budget-nav-bdi')).toBe('/orcamentos/12/bdi');
    expect(href('budget-nav-ner')).toBe('/ner?orcamento=12');
    expect(href('budget-nav-quotations')).toBe('/orcamentos/12/cotacoes');
    expect(href('budget-nav-fit')).toBe('/orcamentos/12/fit');
    expect(href('budget-nav-input-values')).toBe('/orcamentos/12/valores-insumo');
    expect(href('budget-nav-work-plans')).toBe('/orcamentos/12/planos-trabalho');
    expect(href('budget-nav-canteiro')).toBe('/orcamentos/12/canteiro');
    expect(href('budget-nav-local-administration')).toBe('/orcamentos/12/administracao-local');
    expect(active(element)).toEqual(['budget-nav-overview']);
    expect(
      element.querySelector('[data-testid="budget-nav-overview"]')?.getAttribute('aria-current'),
    ).toBe('page');
  });

  it('abre o grupo que contém a tela atual', async () => {
    const { element } = await render({ url: '/orcamentos/12/bdi' });

    const currentGroup = element.querySelector('.budget-group[open] > summary');

    expect(currentGroup?.textContent).toContain('Preços');
    expect(currentGroup?.querySelector('.group-current')?.textContent).toBe('Atual');
    expect(currentGroup?.getAttribute('aria-label')).toBe('Preços, contém a página atual');
    expect(active(element)).toContain('budget-nav-bdi');
  });

  it('esconde o menu do orçamento sem a permissão de consultá-lo', async () => {
    const { element } = await render({
      url: '/orcamentos/12',
      can: (operation) => operation !== 'budget-engine/consultar-orcamento',
    });

    expect(element.querySelector('app-budget-nav')).toBeNull();
  });

  it('acende só a composição do serviço aberto, mesmo repetida em outro serviço', async () => {
    const { element } = await render({ url: '/orcamentos/12/composicoes/4011209?servico=6&no=300' });

    expect(active(element)).toEqual(['/orcamentos/12/composicoes/4011209?servico=6']);
    const details = Array.from(
      element.querySelectorAll('.service-tree details'),
    ) as HTMLDetailsElement[];
    expect(texts(element, '.service-tree summary')).toEqual([
      'S1 — Roçada',
      'S2 — Capina',
      'S3 — Vazio',
    ]);
    expect(details.map((item) => item.open)).toEqual([false, true, false]);
    expect(details[2].textContent).toContain('Sem composições');
    expect(texts(element, '.service-tree details:first-child a')).toEqual([
      '4011209 — Roçada manual',
      '4011210 — Capina manual',
    ]);
    // A antiga árvore "Composição" do menu saiu: a estrutura fica na tela.
    expect(element.querySelector('app-composition-tree')).toBeNull();
  });

  it('mantém aberto ou fechado o serviço que a pessoa escolheu ao navegar', async () => {
    const { fixture, element, router } = await render({
      url: '/orcamentos/12/composicoes/4011209?servico=5',
    });
    const details = () =>
      Array.from(element.querySelectorAll('.service-tree details')) as HTMLDetailsElement[];

    // A pessoa abre o S3 e fecha o S1.
    details()[2].open = true;
    details()[2].dispatchEvent(new Event('toggle'));
    details()[0].open = false;
    details()[0].dispatchEvent(new Event('toggle'));
    await go(fixture, router, '/orcamentos/12/cronograma');

    expect(details().map((item) => item.open)).toEqual([false, false, true]);
    expect(active(element)).toEqual(['budget-nav-schedule']);
  });

  it('acende o NER do orçamento; o cálculo de NER geral não tem link', async () => {
    const { fixture, element, router } = await render({ url: '/ner?orcamento=12' });

    expect(active(element)).toEqual(['budget-nav-ner']);

    await go(fixture, router, '/ner');
    expect(active(element)).toEqual([]);
    expect(element.querySelector('[data-testid="nav-ner"]')).toBeNull();
    expect(element.querySelector('app-budget-nav')).toBeNull();
  });

  it('no projeto, o orçamento aberto fica marcado sem repetir o destaque', async () => {
    const { fixture, element, router } = await render({ url: '/orcamentos/12' });
    fixture.componentInstance.project.set({
      id: '3',
      code: 'P-01',
      description: 'Conserva',
      budgets: [
        { id: '12', description: 'Conserva BR-060' },
        { id: '13', description: 'Outro' },
      ],
    });
    await go(fixture, router, '/orcamentos/12');

    expect(texts(element, '[data-testid="project-nav"] .context-name')).toEqual(['P-01 — Conserva']);
    expect(texts(element, '[data-testid="project-nav"] .project-context-content > app-nav-links a')).toEqual([
      'Visão geral',
      'Equipe do projeto',
      'Preços dos itens próprios',
    ]);
    // Árvore: o menu do orçamento aberto fica logo abaixo do link dele, sem repetir o nome.
    const project = element.querySelector('[data-testid="project-nav"]') as HTMLDetailsElement;
    expect(project.open).toBeTrue();
    const nested = element.querySelectorAll('[data-testid="project-nav"] app-budget-nav');
    expect(nested.length).toBe(1);
    expect(nested[0].previousElementSibling?.getAttribute('data-testid')).toBe('project-nav-budget-12');
    expect(nested[0].querySelector('[data-testid="budget-nav-title"]')).toBeNull();
    expect(element.querySelectorAll('app-budget-nav').length).toBe(1);
    expect(texts(element, 'nav[aria-label="Navegação principal"] > app-nav-links a')).toEqual(['Projetos']);
    const current = element.querySelector('[data-testid="project-nav-budget-12"]');
    expect(current?.classList).toContain('current');
    expect(current?.getAttribute('aria-current')).toBe('true');
    expect(active(element)).toEqual(['budget-nav-overview']);
  });

  describe('cadastros e referências', () => {
    const ids = (element: HTMLElement) =>
      Array.from(element.querySelectorAll('[data-testid="nav-references"] a')).map((link) =>
        link.getAttribute('data-testid'),
      );
    const group = (element: HTMLElement) =>
      element.querySelector('[data-testid="nav-references"]') as HTMLDetailsElement;

    it('mostra as páginas gerais permitidas, aberto fora de um projeto', async () => {
      const { element } = await render({
        url: '/projetos',
        can: (operation) =>
          [
            'budget-engine/listar-projetos',
            'pricebook-engine/buscar-valores-monetarios',
            'budget-engine/listar-cotacoes',
            'budget-engine/listar-bdis',
            'budget-engine/criar-calculo-ner',
            'budget-engine/listar-fornecedores',
          ].includes(operation),
      });

      // Materiais e cotações ficam no orçamento (Cotações).
      expect(ids(element)).toEqual(['nav-occurrences', 'nav-bdi', 'nav-teams']);
      expect(group(element).open).toBeTrue();
      expect(texts(element, '[data-testid="nav-references"] a')).not.toContain('Cálculo de NER');
      // Projetos sem a lista geral de orçamentos (outra permissão).
      expect(texts(element, 'nav[aria-label="Navegação principal"] a')).toEqual(['Projetos']);
    });

    it('o Cotador vê só as páginas sem permissão própria', async () => {
      const { element } = await render({
        can: (operation) => operation === 'budget-engine/listar-cotacoes',
      });

      expect(ids(element)).toEqual(['nav-teams']);
      expect(element.querySelector('[data-testid="nav-projects"]')).toBeNull();
    });

    it('começa fechado no orçamento e guarda a escolha da pessoa', async () => {
      const { fixture, element, router } = await render({ url: '/orcamentos/12' });
      expect(group(element).open).toBeFalse();

      group(element).open = true;
      group(element).dispatchEvent(new Event('toggle'));
      await go(fixture, router, '/orcamentos/12/cronograma');

      expect(group(element).open).toBeTrue();
      expect(localStorage.getItem(REFERENCES_STORAGE_KEY)).toBe('1');
    });

    it('abre sozinho numa página geral, para o item ativo aparecer', async () => {
      localStorage.setItem(REFERENCES_STORAGE_KEY, '0');
      const { element } = await render({ url: '/bdi/4?orcamento=12' });

      expect(group(element).open).toBeTrue();
      expect(active(element)).toEqual([]);
    });
  });

  it('no celular, leva o foco para o menu ao abrir', async () => {
    const { fixture, element } = await render({ url: '/projetos' });
    document.body.appendChild(element);

    fixture.componentRef.setInput('mobileOpen', true);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(element.classList).toContain('sidebar-host-open');
    expect(element.contains(document.activeElement)).toBeTrue();
    element.remove();
  });

  it('mostra o e-mail e sai pela tela de login', async () => {
    const { fixture, element, router } = await render();
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    const closed = jasmine.createSpy('closed');
    fixture.componentInstance.closeRequested.subscribe(closed);

    expect(element.querySelector('.user-email')?.textContent).toContain('pessoa@exemplo.test');
    (element.querySelector('.logout-button') as HTMLButtonElement).click();

    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(closed).toHaveBeenCalled();
  });
});
