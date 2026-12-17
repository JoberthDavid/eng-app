import { provideHttpClient, withXhr } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import {
  SidebarComponent,
  budgetIdFromUrl,
  projectIdFromUrl,
} from './sidebar.component';
import { ProjectService } from '../../services/project.service';
import { Budget } from '../../models/budget.model';
import { AuthService } from '../../core/auth/auth.service';
import { CompositionNavigationService } from '../../services/composition-navigation.service';

describe('SidebarComponent', () => {
  let component: SidebarComponent;
  let fixture: ComponentFixture<SidebarComponent>;

  const authServiceMock = {
    currentUser$: of(null),
    logout: jasmine.createSpy('logout').and.returnValue(of({})),
    clearSession: jasmine.createSpy('clearSession'),
    can: () => true,
    user: () => null,
    isAuthenticated: () => false,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        {
          provide: AuthService,
          useValue: authServiceMock,
        },
        CompositionNavigationService,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });
});

describe('budgetIdFromUrl', () => {
  it('acha o orçamento no caminho ou em ?orcamento=', () => {
    expect(budgetIdFromUrl('/orcamentos/12')).toBe('12');
    expect(budgetIdFromUrl('/orcamentos/12/curva-abc')).toBe('12');
    expect(budgetIdFromUrl('/orcamentos/12#bdi')).toBe('12');
    expect(budgetIdFromUrl('/cotacao-materiais?orcamento=7')).toBe('7');
    expect(budgetIdFromUrl('/orcamentos')).toBeNull();
    expect(budgetIdFromUrl('/projetos/3')).toBeNull();
    expect(budgetIdFromUrl('/cotacao-materiais?orcamento=abc')).toBeNull();
  });
});

describe('projectIdFromUrl', () => {
  it('acha o projeto no caminho', () => {
    expect(projectIdFromUrl('/projetos/3')).toBe('3');
    expect(projectIdFromUrl('/projetos/3/equipe')).toBe('3');
    expect(projectIdFromUrl('/projetos')).toBeNull();
    expect(projectIdFromUrl('/orcamentos/3')).toBeNull();
  });
});

describe('SidebarComponent: serviços e composições do orçamento', () => {
  it('lista os serviços e abre o da composição aberta', async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withXhr()),
        {
          provide: AuthService,
          useValue: {
            currentUser$: of(null),
            can: () => true,
            user: () => null,
            isAuthenticated: () => false,
          },
        },
        CompositionNavigationService,
      ],
    }).compileComponents();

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
            {
              id: '9',
              code: '4011209',
              description: 'Roçada manual',
              quantity: 10,
            },
          ],
        },
        {
          id: '6',
          code: 'S2',
          description: 'Capina',
          unit: 'm²',
          quantity: 5,
          compositions: [],
        },
      ],
    } as unknown as Budget;
    spyOn(TestBed.inject(ProjectService), 'getBudgetById').and.callFake((id) =>
      id === '12' ? budget : null,
    );

    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl(
      '/orcamentos/12/composicoes/4011209?servico=5',
    );
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(
      element.querySelector('.budget-navigation .navigation-title')
        ?.textContent,
    ).toContain('Conserva BR-060');
    const details = Array.from(
      element.querySelectorAll('.service-tree details'),
    ) as HTMLDetailsElement[];
    expect(
      details.map((item) => item.querySelector('summary')?.textContent?.trim()),
    ).toEqual(['S1 — Roçada', 'S2 — Capina']);
    expect(details.map((item) => item.open)).toEqual([true, false]);
    const link = details[0].querySelector('a');
    expect(link?.textContent?.trim()).toBe('4011209 — Roçada manual');
    expect(link?.getAttribute('href')).toBe(
      '/orcamentos/12/composicoes/4011209?servico=5',
    );
    expect(details[1].textContent).toContain('Sem composições');
  });
});

describe('SidebarComponent no orçamento', () => {
  it('mostra o menu do orçamento aberto', async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withXhr()),
        {
          provide: AuthService,
          useValue: {
            currentUser$: of(null),
            can: (operation: string) =>
              operation !== 'budget-engine/consultar-materiais-asfalticos',
            user: () => null,
            isAuthenticated: () => false,
          },
        },
        CompositionNavigationService,
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="budget-nav-abc"]')).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/orcamentos/12');
    fixture.detectChanges();

    const links = Array.from(
      element.querySelectorAll('.budget-navigation a'),
    ).map((link) => link.textContent?.trim());
    expect(links).toEqual([
      'Serviços',
      'NER',
      'BDI',
      'Transportes',
      'Mobilização',
      'Cotações',
      'Cronograma',
      'Curva ABC',
      'Comentários',
    ]);
    expect(
      element
        .querySelector('[data-testid="budget-nav-bdi"]')
        ?.getAttribute('href'),
    ).toBe('/orcamentos/12/bdi');
    expect(
      element
        .querySelector('[data-testid="budget-nav-ner"]')
        ?.getAttribute('href'),
    ).toBe('/ner?orcamento=12');
    expect(
      element
        .querySelector('[data-testid="budget-nav-quotations"]')
        ?.getAttribute('href'),
    ).toBe('/cotacao-materiais?orcamento=12');
  });
});

describe('SidebarComponent: cadastros e referências', () => {
  async function render(allowed: string[]) {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        {
          provide: AuthService,
          useValue: {
            currentUser$: of(null),
            logout: () => of({}),
            clearSession: () => undefined,
            me: () => of(null),
            can: (operation: string) => allowed.includes(operation),
            user: () => null,
            isAuthenticated: () => true,
          },
        },
        CompositionNavigationService,
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const ids = (element: HTMLElement) =>
    Array.from(
      element.querySelectorAll('[data-testid="nav-references"] a'),
    ).map((link) => link.getAttribute('data-testid'));

  it('mostra as páginas gerais permitidas, aberto fora de um projeto', async () => {
    const element = await render([
      'budget-engine/listar-projetos',
      'pricebook-engine/buscar-valores-monetarios',
      'budget-engine/listar-cotacoes',
      'budget-engine/listar-bdis',
      'budget-engine/criar-calculo-ner',
      'budget-engine/listar-fornecedores',
    ]);

    expect(ids(element)).toEqual([
      'nav-materials',
      'nav-quotations',
      'nav-bdi',
      'nav-ner',
      'nav-occurrences',
      'nav-teams',
      'nav-fit',
    ]);
    expect(
      (
        element.querySelector(
          '[data-testid="nav-references"]',
        ) as HTMLDetailsElement
      ).open,
    ).toBeTrue();
    expect(
      element.querySelector('[data-testid="nav-teams"]')?.getAttribute('href'),
    ).toBe('/equipes');
  });

  it('o Cotador vê só Cotações e Equipes', async () => {
    const element = await render(['budget-engine/listar-cotacoes']);

    expect(ids(element)).toEqual(['nav-quotations', 'nav-teams']);
    expect(element.querySelector('[data-testid="nav-projects"]')).toBeNull();
  });
});
