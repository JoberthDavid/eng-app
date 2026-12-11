import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';

import { ProjectPageComponent } from './project-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  apiBudgetFixture,
  apiProjectFixture
} from '../../../core/integrations/budget/budget-api.fixtures';

const url = (operation: string) =>
  integrationUrl('budget-engine', operation);

describe('ProjectPageComponent', () => {
  let component: ProjectPageComponent;
  let fixture: ComponentFixture<ProjectPageComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectPageComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: '1' }) } }
        }
      ]
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProjectPageComponent);
    component = fixture.componentInstance;

    fixture.detectChanges();

    http.expectOne(req => req.url === url('consultar-projeto')).flush(apiProjectFixture());
    http.expectOne(req => req.url === url('listar-orcamentos')).flush([]);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('carrega o projeto', () => {
    expect(component.project()?.code).toBe('PRJ-001');
    expect(fixture.nativeElement.textContent).toContain('Nenhum orçamento cadastrado');
  });

  it('cria o orçamento com UF, data-base e trechos por SNV', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({
      description: 'Conservação 2027',
      sourceFileUf: 'go',
      monetaryBaseDate: '2026-07-01',
      highway: 'BR-060',
      snv: '060BGO0010, 060BGO0030'
    });

    component.createBudget();

    const request = http.expectOne(url('criar-orcamento'));

    expect(request.request.body).toEqual({
      project_id: 1,
      description: 'Conservação 2027',
      source_file_uf: 'GO',
      monetary_base_date: '2026-07-01',
      methodology: 'SC',
      type_system: 'ON',
      domains: [
        { highway: 'BR-060', initial_km: null, final_km: null, snv: '060BGO0010' },
        { highway: 'BR-060', initial_km: null, final_km: null, snv: '060BGO0030' }
      ]
    });

    request.flush(apiBudgetFixture());
    fixture.detectChanges();

    expect(component.showCreateBudgetForm()).toBeFalse();
    expect(component.project()?.budgets.length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Rascunho');
  });

  it('não envia o orçamento sem UF e data-base', () => {
    component.openCreateBudget();
    component.budgetForm.patchValue({ highway: 'BR-060' });

    component.createBudget();

    http.expectNone(url('criar-orcamento'));
  });
});
