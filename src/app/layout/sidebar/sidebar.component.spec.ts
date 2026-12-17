import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { SidebarComponent, budgetIdFromUrl } from './sidebar.component';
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
    isAuthenticated: () => false
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        {
          provide: AuthService,
          useValue: authServiceMock
        },
        CompositionNavigationService
      ]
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


describe('SidebarComponent no orçamento', () => {
  it('mostra o menu do orçamento aberto', async () => {
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        {
          provide: AuthService,
          useValue: {
            currentUser$: of(null),
            can: (operation: string) => operation !== 'budget-engine/consultar-materiais-asfalticos',
            user: () => null,
            isAuthenticated: () => false
          }
        },
        CompositionNavigationService
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[data-testid="budget-nav-abc"]')).toBeNull();

    await TestBed.inject(Router).navigateByUrl('/orcamentos/12');
    fixture.detectChanges();

    const links = Array.from(element.querySelectorAll('.budget-navigation a')).map(link => link.textContent?.trim());
    expect(links).toEqual([
      'Serviços', 'Comentários', 'BDI', 'NER', 'Curva ABC', 'Cronograma', 'Transportes', 'Cotações'
    ]);
    expect(element.querySelector('[data-testid="budget-nav-bdi"]')?.getAttribute('href')).toBe('/orcamentos/12/bdi');
    expect(element.querySelector('[data-testid="budget-nav-ner"]')?.getAttribute('href')).toBe('/ner?orcamento=12');
    expect(element.querySelector('[data-testid="budget-nav-quotations"]')?.getAttribute('href'))
      .toBe('/cotacao-materiais?orcamento=12');
  });
});
