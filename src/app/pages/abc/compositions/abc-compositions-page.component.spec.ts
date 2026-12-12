import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { AbcCompositionsPageComponent } from './abc-compositions-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import { ApiAbcCompositions } from '../../../core/integrations/budget/budget-api.models';
import { ProjectService } from '../../../services/project.service';

const ABC_URL = integrationUrl('budget-engine', 'curva-abc-composicoes');
const CATALOG_URL = integrationUrl('pricebook-engine', 'buscar-composicoes');

const item = (
  order: number,
  code: string,
  totalCost: string,
  participation: string,
  accumulated: string,
  classification: 'A' | 'B' | 'C'
) => ({
  order,
  composition_id: code,
  reference_base_date: '2023-07-01',
  quantity: '120.000000',
  unit_cost: '0.17',
  total_cost: totalCost,
  total_price: totalCost,
  participation,
  accumulated_participation: accumulated,
  classification,
  service_codes: ['S1', 'S2']
});

const RESPONSE: ApiAbcCompositions = {
  budget_id: 1,
  calculation_id: 'calc',
  monetary_base_date: '2023-07-01',
  curve: {
    a_limit: '80',
    b_limit: '95',
    total_cost: '4020.40',
    total_price: '4024.65',
    composition_count: 2,
    classes: [
      { classification: 'A', count: 1, total_cost: '4000.00', participation: '99.4926' },
      { classification: 'B', count: 0, total_cost: '0.00', participation: '0.0000' },
      { classification: 'C', count: 1, total_cost: '20.40', participation: '0.5074' }
    ],
    items: [
      item(1, '0307731', '4000.00', '99.4926', '99.4926', 'A'),
      item(2, '1416201', '20.40', '0.5074', '100.0000', 'C')
    ]
  },
  issues: [
    {
      code: 'COMPOSITION_WITHOUT_BDI',
      severity: 'WARNING',
      entity: 'CompositionItem',
      entity_id: '0307731',
      message: 'A composição 0307731 do serviço S1 está sem BDI: o preço é o custo direto.'
    }
  ]
};

const catalogItem = (code: string, description: string, unit: string) => ({
  id: 1,
  composition_group: 'G',
  generic_item: code,
  generic_description: description,
  unit,
  fic: '0',
  production: '1'
});

describe('AbcCompositionsPageComponent', () => {
  let fixture: ComponentFixture<AbcCompositionsPageComponent>;
  let component: AbcCompositionsPageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AbcCompositionsPageComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '1' }) } }
        },
        // As abas de insumos ainda usam dados de demonstração.
        { provide: ProjectService, useValue: { getBudgetById: () => null, getById: () => null } }
      ]
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AbcCompositionsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const flushAbc = (body: ApiAbcCompositions = RESPONSE) => {
    const request = http.expectOne(req => req.url === ABC_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
  };

  it('mostra a curva do budget-engine com descrição e unidade do pricebook', () => {
    expect(text()).toContain('Calculando a curva ABC');

    flushAbc();

    const catalog = http.expectOne(req => req.url === CATALOG_URL);
    expect(catalog.request.params.get('generic_item__code__in')).toBe('0307731,1416201');
    expect(catalog.request.params.get('data_base')).toBe('2023-07-01');
    catalog.flush({
      results: [
        catalogItem('0307731', 'Concreto fck 25 MPa', 'm³'),
        catalogItem('1416201', 'Solda de topo', 'un')
      ]
    });
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.abc-composition-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Concreto fck 25 MPa');
    expect(rows[0].textContent).toContain('m³');
    expect(rows[0].textContent).toContain('99,49%');
    expect(rows[0].querySelector('.class-badge')?.getAttribute('data-class')).toBe('A');
    expect(rows[1].textContent).toContain('S1, S2');
    expect(rows[1].textContent).toContain('100,00%');
    expect(rows[1].textContent).toContain('C');
    expect(fixture.nativeElement.querySelectorAll('app-abc-pareto-chart path.bar').length).toBe(2);

    expect(component.compositions?.totalCost).toContain('4.020,40');
    expect(component.compositions?.classACount).toBe('1');
    expect(component.compositions?.classCParticipation).toBe('0,51%');
    expect(text()).toContain('07/2023');
    expect(text()).toContain('A até 80%, B até 95%');
    expect(text()).toContain('está sem BDI');
  });

  it('sem o pricebook, mostra o código no lugar da descrição', () => {
    flushAbc();
    http.expectOne(req => req.url === CATALOG_URL).flush('erro', { status: 502, statusText: 'Bad Gateway' });
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.abc-composition-row');
    expect(rows.length).toBe(2);
    expect(component.compositions?.items[0].description).toBe('0307731');
    expect(component.compositions?.items[0].unit).toBe('—');
  });

  it('sem custo calculado, mostra as issues e nenhuma curva', () => {
    flushAbc({
      ...RESPONSE,
      curve: null,
      issues: [
        { ...RESPONSE.issues[0] },
        {
          code: 'COMPOSITION_CALCULATION_ERROR',
          severity: 'CRITICAL',
          entity: 'CompositionItem',
          entity_id: '9999999',
          message: 'Composição não encontrada: 9999999'
        }
      ]
    });
    fixture.detectChanges();

    expect(text()).toContain('Sem custo calculado, não há curva ABC');
    const issues = fixture.nativeElement.querySelectorAll('.abc-issues li');
    // CRITICAL primeiro.
    expect(issues[0].textContent).toContain('Composição não encontrada: 9999999');
    expect(issues.length).toBe(2);
  });

  it('orçamento inexistente', () => {
    http.expectOne(req => req.url === ABC_URL).flush({ detail: 'x' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('Orçamento não encontrado');
  });

  it('erro no cálculo permite tentar de novo', () => {
    http.expectOne(req => req.url === ABC_URL).flush('erro', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(text()).toContain('Não foi possível calcular a curva ABC');

    const retry: HTMLButtonElement = fixture.nativeElement.querySelector('.abc-error button');
    retry.click();

    flushAbc({ ...RESPONSE, curve: { ...RESPONSE.curve!, items: [], composition_count: 0 }, issues: [] });
    fixture.detectChanges();

    expect(text()).toContain('O orçamento ainda não tem composições');
  });
});
