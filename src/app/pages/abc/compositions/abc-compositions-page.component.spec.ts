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

import { AbcCompositionsPageComponent } from './abc-compositions-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  ApiAbcCompositions,
  ApiAbcInputItem,
  ApiAbcInputs,
} from '../../../core/integrations/budget/budget-api.models';

const ABC_URL = integrationUrl('budget-engine', 'curva-abc-composicoes');
const CATALOG_URL = integrationUrl('pricebook-engine', 'buscar-composicoes');
const INPUTS_URL = integrationUrl('budget-engine', 'curva-abc-insumos');

const item = (
  order: number,
  code: string,
  totalCost: string,
  participation: string,
  accumulated: string,
  classification: 'A' | 'B' | 'C',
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
  service_codes: ['S1', 'S2'],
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
      {
        classification: 'A',
        count: 1,
        total_cost: '4000.00',
        participation: '99.4926',
      },
      {
        classification: 'B',
        count: 0,
        total_cost: '0.00',
        participation: '0.0000',
      },
      {
        classification: 'C',
        count: 1,
        total_cost: '20.40',
        participation: '0.5074',
      },
    ],
    items: [
      item(1, '0307731', '4000.00', '99.4926', '99.4926', 'A'),
      item(2, '1416201', '20.40', '0.5074', '100.0000', 'C'),
    ],
  },
  issues: [
    {
      code: 'COMPOSITION_WITHOUT_BDI',
      severity: 'WARNING',
      entity: 'CompositionItem',
      entity_id: '0307731',
      message:
        'A composição 0307731 do serviço S1 está sem BDI: o preço é o custo direto.',
    },
  ],
};

const inputItem = (overrides: Partial<ApiAbcInputItem>): ApiAbcInputItem => ({
  order: 1,
  code: 'M0798',
  description: 'Cimento Portland CP II-32',
  unit: 'kg',
  quantity: '1505.130000',
  unit_price: '0.6000',
  productive_quantity: null,
  unproductive_quantity: null,
  productive_price: null,
  unproductive_price: null,
  total_cost: '903.08',
  participation: '90.0000',
  accumulated_participation: '90.0000',
  classification: 'A',
  composition_codes: ['0307731', '1416201'],
  ...overrides,
});

const INPUTS: ApiAbcInputs = {
  budget_id: 1,
  monetary_base_date: '2023-07-01',
  curve: {
    a_limit: '80',
    b_limit: '95',
    compositions_cost: '1203.40',
    inputs_cost: '1203.47',
    fic_cost: '0.00',
    rounding: '-0.07',
    rounding_by_composition: [{ composition_id: '5914359', value: '-0.07' }],
    group_totals: { MA: '1003.40', EQ: '200.07' },
    groups: [
      {
        group: 'MA',
        total_cost: '1003.40',
        input_count: 2,
        classes: [
          {
            classification: 'A',
            count: 1,
            total_cost: '903.08',
            participation: '90.0000',
          },
          {
            classification: 'C',
            count: 1,
            total_cost: '100.32',
            participation: '10.0000',
          },
        ],
        items: [
          inputItem({}),
          inputItem({
            order: 2,
            code: 'M0001',
            description: 'Areia média',
            unit: 'm³',
            quantity: '1.000000',
            unit_price: '100.3200',
            total_cost: '100.32',
            participation: '10.0000',
            accumulated_participation: '100.0000',
            classification: 'C',
            composition_codes: ['0307731'],
          }),
        ],
      },
      {
        group: 'EQ',
        total_cost: '200.07',
        input_count: 1,
        classes: [
          {
            classification: 'A',
            count: 1,
            total_cost: '200.07',
            participation: '100.0000',
          },
        ],
        items: [
          inputItem({
            code: 'E9571',
            description: 'Betoneira 600 l',
            unit: 'h',
            quantity: '2.500000',
            unit_price: null,
            productive_quantity: '2.000000',
            unproductive_quantity: '0.500000',
            productive_price: '90.0000',
            unproductive_price: '40.1400',
            total_cost: '200.07',
            participation: '100.0000',
            accumulated_participation: '100.0000',
          }),
        ],
      },
    ],
  },
  issues: [],
  cache: { hits: 2, misses: 1, refreshed: false },
};

const catalogItem = (code: string, description: string, unit: string) => ({
  id: 1,
  composition_group: 'G',
  generic_item: code,
  generic_description: description,
  unit,
  fic: '0',
  production: '1',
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
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ budgetId: '1' }) },
          },
        },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AbcCompositionsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const flushAbc = (body: ApiAbcCompositions = RESPONSE) => {
    const request = http.expectOne((req) => req.url === ABC_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
  };

  it('mostra a curva do budget-engine com descrição e unidade do pricebook', () => {
    expect(text()).toContain('Calculando a curva ABC');

    flushAbc();

    const catalog = http.expectOne((req) => req.url === CATALOG_URL);
    expect(catalog.request.params.get('generic_item__code__in')).toBe(
      '0307731,1416201',
    );
    expect(catalog.request.params.get('data_base')).toBe('2023-07-01');
    catalog.flush({
      results: [
        catalogItem('0307731', 'Concreto fck 25 MPa', 'm³'),
        catalogItem('1416201', 'Solda de topo', 'un'),
      ],
    });
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.abc-composition-row');
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Concreto fck 25 MPa');
    expect(rows[0].textContent).toContain('m³');
    expect(rows[0].textContent).toContain('99,49%');
    expect(
      rows[0].querySelector('.class-badge')?.getAttribute('data-class'),
    ).toBe('A');
    expect(rows[1].textContent).toContain('S1, S2');
    expect(rows[1].textContent).toContain('100,00%');
    expect(rows[1].textContent).toContain('C');
    expect(
      fixture.nativeElement.querySelectorAll('app-abc-pareto-chart path.bar')
        .length,
    ).toBe(2);

    expect(component.compositions?.totalCost).toContain('4.020,40');
    expect(component.compositions?.classACount).toBe('1');
    expect(component.compositions?.classCParticipation).toBe('0,51%');
    expect(text()).toContain('jul/2023');
    expect(text()).toContain('A até 80%, B até 95%');
    expect(text()).toContain('está sem BDI');
  });

  it('composição própria: descrição e unidade do cadastro do projeto', () => {
    flushAbc({
      ...RESPONSE,
      curve: {
        ...RESPONSE.curve!,
        items: [RESPONSE.curve!.items[0], { ...RESPONSE.curve!.items[1], composition_id: 'PC-0002' }],
      },
    });

    http.expectOne((req) => req.url === CATALOG_URL).flush({
      results: [catalogItem('0307731', 'Concreto fck 25 MPa', 'm³')],
    });
    http
      .expectOne((req) => req.url === integrationUrl('budget-engine', 'consultar-orcamento'))
      .flush({ id: 1, project_id: 7, services: [], bdis: [] });
    const own = http.expectOne((req) => req.url === integrationUrl('budget-engine', 'listar-itens-proprios'));
    expect(own.request.params.get('project_id')).toBe('7');
    expect(own.request.params.get('kind')).toBe('CO');
    own.flush({
      results: [{ id: 3, kind: 'CO', code: 'PC-0002', description: 'Sinalização provisória', unit: 'vb' }],
    });
    fixture.detectChanges();

    const items = component.compositions?.items ?? [];
    expect(items[1].description).toBe('Sinalização provisória');
    expect(items[1].unit).toBe('vb');
    expect(items[0].description).toBe('Concreto fck 25 MPa');
  });

  it('sem o pricebook, mostra o código no lugar da descrição', () => {
    flushAbc();
    http
      .expectOne((req) => req.url === CATALOG_URL)
      .flush('erro', { status: 502, statusText: 'Bad Gateway' });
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
          message: 'Composição não encontrada: 9999999',
        },
      ],
    });
    fixture.detectChanges();

    expect(text()).toContain('Sem custo calculado, não há curva ABC');
    const issues = fixture.nativeElement.querySelectorAll('.abc-issues li');
    // CRITICAL primeiro.
    expect(issues[0].textContent).toContain(
      'Composição não encontrada: 9999999',
    );
    expect(issues.length).toBe(2);
  });

  it('orçamento inexistente', () => {
    http
      .expectOne((req) => req.url === ABC_URL)
      .flush({ detail: 'x' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();

    expect(text()).toContain('Orçamento não encontrado');
  });

  it('erro no cálculo permite tentar de novo', () => {
    http
      .expectOne((req) => req.url === ABC_URL)
      .flush('erro', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(text()).toContain('Não foi possível calcular a curva ABC');

    const retry: HTMLButtonElement =
      fixture.nativeElement.querySelector('.abc-error button');
    retry.click();

    flushAbc({
      ...RESPONSE,
      curve: { ...RESPONSE.curve!, items: [], composition_count: 0 },
      issues: [],
    });
    fixture.detectChanges();

    expect(text()).toContain('O orçamento ainda não tem composições');
  });

  describe('abas de insumos', () => {
    const openTab = (label: string) => {
      flushAbc({
        ...RESPONSE,
        curve: { ...RESPONSE.curve!, items: [], composition_count: 0 },
        issues: [],
      });
      const button = [
        ...fixture.nativeElement.querySelectorAll('nav.tabs button'),
      ].find((item: HTMLButtonElement) =>
        item.textContent?.includes(label),
      ) as HTMLButtonElement;
      button.click();
      fixture.detectChanges();
    };

    const flushInputs = (
      body: ApiAbcInputs = INPUTS,
      refresh: string | null = null,
    ) => {
      const request = http.expectOne((req) => req.url === INPUTS_URL);
      expect(request.request.method).toBe('GET');
      expect(request.request.params.get('budget_id')).toBe('1');
      expect(request.request.params.get('refresh')).toBe(refresh);
      request.flush(body);
      fixture.detectChanges();
    };

    it('só consulta os insumos ao abrir a aba, e uma vez para os três grupos', () => {
      flushAbc();
      http.expectOne((req) => req.url === CATALOG_URL).flush({ results: [] });
      http.expectNone((req) => req.url === INPUTS_URL);

      component.selectTab('MATERIALS');
      fixture.detectChanges();
      expect(text()).toContain('Explodindo as composições');
      flushInputs();

      component.selectTab('EQUIPMENT');
      component.selectTab('LABOR');
      fixture.detectChanges();
      http.expectNone((req) => req.url === INPUTS_URL);
    });

    it('mostra a curva de materiais com conciliação e composições de origem', () => {
      openTab('Materiais');
      flushInputs();

      const rows = fixture.nativeElement.querySelectorAll('.abc-input-row');
      expect(rows.length).toBe(2);
      expect(rows[0].textContent).toContain('M0798');
      expect(rows[0].textContent).toContain('Cimento Portland CP II-32');
      expect(rows[0].textContent).toContain('0307731, 1416201');
      expect(rows[0].textContent).toContain('90,00%');
      expect(
        rows[1].querySelector('.class-badge')?.getAttribute('data-class'),
      ).toBe('C');
      expect(text()).toContain('Curva ABC de materiais');
      expect(text()).toContain('PREÇO UNITÁRIO');
      expect(text()).not.toContain('H. PRODUTIVAS');
      expect(
        fixture.nativeElement.querySelectorAll('app-abc-pareto-chart path.bar')
          .length,
      ).toBe(2);

      expect(component.currentSummary?.totalCost).toContain('1.003,40');
      expect(component.currentSummary?.classACount).toBe('1');
      const reconciliation = fixture.nativeElement.querySelector(
        '[data-testid="abc-reconciliation"]',
      );
      expect(reconciliation.textContent).toContain('1.203,47');
      expect(reconciliation.textContent).toContain('1.203,40');
      const byComposition = fixture.nativeElement.querySelector('[data-testid="abc-rounding-by-composition"]');
      expect(byComposition.textContent).toContain('5914359');
    });

    it('equipamento mostra horas produtivas e improdutivas', () => {
      openTab('Equipamentos');
      flushInputs();

      expect(text()).toContain('H. PRODUTIVAS');
      expect(text()).toContain('CHI');
      const row = fixture.nativeElement.querySelector('.abc-input-row');
      expect(row.textContent).toContain('Betoneira 600 l');
      expect(row.textContent).toContain('90,00');
      expect(row.textContent).toContain('40,14');
    });

    it('grupo sem itens mostra estado vazio', () => {
      openTab('Mão de obra');
      flushInputs();

      expect(
        fixture.nativeElement.querySelectorAll('.abc-input-row').length,
      ).toBe(0);
      expect(text()).toContain('não têm mão de obra');
    });

    it('sem custo calculado mostra as issues', () => {
      openTab('Materiais');
      flushInputs({
        ...INPUTS,
        curve: null,
        issues: [
          {
            code: 'COMPOSITION_CALCULATION_ERROR',
            severity: 'CRITICAL',
            entity: 'CompositionItem',
            entity_id: '9999999',
            message: 'Composição não encontrada: 9999999',
          },
        ],
      });

      expect(text()).toContain('Sem custo calculado, não há curva ABC');
      expect(
        fixture.nativeElement.querySelector('.abc-issues li').textContent,
      ).toContain('Composição não encontrada');
    });

    it('erro permite tentar de novo', () => {
      openTab('Materiais');
      http
        .expectOne((req) => req.url === INPUTS_URL)
        .flush('erro', { status: 502, statusText: 'Bad Gateway' });
      fixture.detectChanges();

      expect(text()).toContain(
        'Não foi possível calcular a curva ABC dos insumos',
      );
      (
        fixture.nativeElement.querySelector(
          '.abc-error button',
        ) as HTMLButtonElement
      ).click();
      flushInputs();

      expect(
        fixture.nativeElement.querySelectorAll('.abc-input-row').length,
      ).toBe(2);
    });

    it('informa quantas composições vieram do cache', () => {
      openTab('Materiais');
      flushInputs();

      expect(
        fixture.nativeElement.querySelector('[data-testid="abc-cache"]')
          .textContent,
      ).toContain('Valorização: 2 composições do cache, 1 calculada agora.');
    });

    it('recalcular pede ao backend para ignorar o cache', () => {
      openTab('Materiais');
      flushInputs();

      (
        fixture.nativeElement.querySelector(
          '.abc-recalculate',
        ) as HTMLButtonElement
      ).click();
      fixture.detectChanges();
      expect(
        fixture.nativeElement.querySelector('.abc-recalculate'),
      ).toBeNull();

      flushInputs(
        { ...INPUTS, cache: { hits: 0, misses: 3, refreshed: true } },
        'true',
      );

      expect(
        fixture.nativeElement.querySelector('[data-testid="abc-cache"]')
          .textContent,
      ).toContain('3 composições recalculadas agora.');
      expect(
        fixture.nativeElement.querySelectorAll('.abc-input-row').length,
      ).toBe(2);
    });
  });
});
