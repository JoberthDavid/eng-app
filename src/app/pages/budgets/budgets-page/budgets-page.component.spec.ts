import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { BudgetsPageComponent } from './budgets-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  apiBudgetFixture,
  apiProjectFixture,
} from '../../../core/integrations/budget/budget-api.fixtures';

const url = (operation: string) => integrationUrl('budget-engine', operation);

describe('BudgetsPageComponent', () => {
  let component: BudgetsPageComponent;
  let fixture: ComponentFixture<BudgetsPageComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BudgetsPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('lista os orçamentos de todos os projetos', () => {
    http.expectOne(url('listar-projetos')).flush([apiProjectFixture()]);
    http
      .expectOne((req) => req.url === url('consultar-projeto'))
      .flush(apiProjectFixture());
    http
      .expectOne((req) => req.url === url('listar-orcamentos'))
      .flush([apiBudgetFixture({ status: 'ACTIVE' })]);

    fixture.detectChanges();

    expect(component.rows().length).toBe(1);
    expect(component.activeCount()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('PRJ-001');
  });

  it('mostra que não há orçamentos quando não há projetos', () => {
    http.expectOne(url('listar-projetos')).flush([]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(
      'Nenhum orçamento cadastrado',
    );
  });
});
