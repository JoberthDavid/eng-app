import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import { BudgetCommentsPageComponent } from './budget-comments-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { ApiBudgetComment } from '../../core/integrations/budget/budget-api.models';
import { AuthService } from '../../core/auth/auth.service';
import { apiBudgetFixture } from '../../core/integrations/budget/budget-api.fixtures';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const COMMENT: ApiBudgetComment = {
  id: 1,
  budget_id: 10,
  service_id: null,
  service_code: null,
  budget_composition_id: null,
  composition_id: null,
  text: 'Rever a quantidade',
  author_email: 'rev@example.com',
  status: 'OPEN',
  response: '',
  resolved_by_email: '',
  resolved_at: null,
  created_at: '2026-12-17T10:00:00Z',
};

describe('BudgetCommentsPageComponent', () => {
  let fixture: ComponentFixture<BudgetCommentsPageComponent>;
  let component: BudgetCommentsPageComponent;
  let http: HttpTestingController;

  function setUp(permissions: string[]): void {
    TestBed.configureTestingModule({
      imports: [BudgetCommentsPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ budgetId: '10' }) },
          },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '7',
      email: 'u@example.com',
      is_active: true,
      permissions,
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetCommentsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(apiBudgetFixture());
    http
      .expectOne((req) => req.url === url('listar-comentarios-orcamento'))
      .flush([COMMENT]);
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('revisor comenta, mas não aceita nem recusa', () => {
    setUp([
      'budget-engine/listar-comentarios-orcamento',
      'budget-engine/criar-comentario-orcamento',
    ]);
    expect(fixture.nativeElement.textContent).toContain('Rever a quantidade');
    expect(fixture.nativeElement.textContent).not.toContain('Aceitar');

    component.text = 'Faltou o transporte';
    component.add();
    const request = http.expectOne(url('criar-comentario-orcamento'));
    expect(request.request.body).toEqual({
      budget_id: 10,
      text: 'Faltou o transporte',
      service_id: null,
    });
    request.flush({ ...COMMENT, id: 2, text: 'Faltou o transporte' });
    expect(component.comments().map((item) => item.id)).toEqual([2, 1]);
  });

  it('orçamentista aceita com resposta', () => {
    setUp([
      'budget-engine/listar-comentarios-orcamento',
      'budget-engine/responder-comentario-orcamento',
    ]);
    expect(
      fixture.nativeElement.querySelector('[data-testid="add-comment"]'),
    ).toBeNull();

    component.responses[1] = 'Corrigido';
    component.resolve(COMMENT, 'ACCEPTED');
    const request = http.expectOne(url('responder-comentario-orcamento'));
    expect(request.request.body).toEqual({
      budget_id: 10,
      comment_id: 1,
      status: 'ACCEPTED',
      response: 'Corrigido',
    });
    request.flush({
      ...COMMENT,
      status: 'ACCEPTED',
      response: 'Corrigido',
      resolved_by_email: 'u@example.com',
    });

    expect(component.openCount()).toBe(0);
    expect(component.visible().length).toBe(0);
    component.filter.set('ALL');
    expect(component.visible()[0].status).toBe('ACCEPTED');
  });
});
