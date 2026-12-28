import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
import {
  ActivatedRoute,
  Router,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { of } from 'rxjs';
import { By } from '@angular/platform-browser';

import { BudgetPageComponent, latestIsoDate } from './budget-page.component';
import { BudgetCompositionFormComponent } from './composition-form/budget-composition-form.component';
import { BudgetEditFormComponent } from './edit-form/budget-edit-form.component';
import { CompositionService } from '../../../core/integrations/composition/composition.service';
import { integrationUrl } from '../../../core/api/api-url';
import { apiBudgetFixture } from '../../../core/integrations/budget/budget-api.fixtures';
import { ApiBudgetBdi } from '../../../core/integrations/budget/budget-api.models';
import { SicroItem } from '../../../models/sicro.models';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { detectOnPush } from '../../../core/view/detect-on-push.testing';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const SEARCH_URL = integrationUrl('pricebook-engine', 'buscar-itens');
const COMPOSITION_URL = integrationUrl('pricebook-engine', 'buscar-composicoes');

const LINK: ApiBudgetBdi = {
  id: 5,
  bdi_id: 3,
  bdi_name: 'BDI padrão',
  bdi_slug: 'bdi-padrao',
  composition_count: 0,
  created_at: '2026-12-11T10:00:00Z',
};

/** Resposta do calcular-orcamento com um serviço e uma composição. */
const calculated = (unitCost: string, totalCost: string) => ({
  calculation_id: 'c-1',
  budget: {
    total_cost: totalCost,
    services: [
      {
        id: '100',
        code: 'S-01',
        unit_cost: '0',
        total_cost: totalCost,
        compositions: [
          {
            composition_id: 'x',
            reference_base_date: '2023-07-01',
            factor: '1',
            unit_cost: unitCost,
            total_cost: totalCost,
          },
        ],
      },
    ],
  },
  issues: [],
});

/** Itens que o catálogo devolve às descrições das composições (code__in). */
let catalogItems: SicroItem[] = [];

/** UC-19: composições próprias do projeto (listar-itens-proprios). */
let ownCompositions: object[] = [];

describe('BudgetPageComponent', () => {
  let component: BudgetPageComponent;
  let fixture: ComponentFixture<BudgetPageComponent>;
  let http: HttpTestingController;

  const compositionServiceMock = {
    calculate: jasmine.createSpy('calculate'),
    calculateDetail: jasmine.createSpy('calculateDetail'),
  };

  async function setUp(
    budget = apiBudgetFixture(),
    queryParams: Record<string, string> = {},
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '10' }),
              queryParamMap: convertToParamMap(queryParams),
            },
          },
        },
        { provide: CompositionService, useValue: compositionServiceMock },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetPageComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);

    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(budget);
    flushDescriptions();
    detectOnPush(fixture);
  }

  /** Igual a setUp, para uso dentro de fakeAsync. */
  function setUpSync(budget = apiBudgetFixture()): void {
    TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '10' }),
              queryParamMap: convertToParamMap({}),
            },
          },
        },
        { provide: CompositionService, useValue: compositionServiceMock },
      ],
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetPageComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);

    http
      .expectOne((req) => req.url === url('consultar-orcamento'))
      .flush(budget);
    flushDescriptions();
    detectOnPush(fixture);
  }

  function flushOwn(): void {
    http
      .match((req) => req.url === url('listar-itens-proprios'))
      .forEach((request) => request.flush({ results: ownCompositions }));
  }

  function flushDescriptions(): void {
    flushOwn();
    http
      .match((req) => req.url === SEARCH_URL && req.params.has('code__in'))
      .forEach((request) =>
        request.flush({
          count: catalogItems.length,
          next: null,
          previous: null,
          results: catalogItems,
        }),
      );
  }

  /** Abre o formulário de composição e devolve o componente filho. */
  function openForm(): BudgetCompositionFormComponent {
    detectOnPush(fixture);
    const form = fixture.debugElement.query(
      By.directive(BudgetCompositionFormComponent),
    ).componentInstance;
    flushOwn();
    return form;
  }

  /** Abre o formulário de dados do orçamento e devolve o filho. */
  function openEditForm(): BudgetEditFormComponent {
    detectOnPush(fixture);
    return fixture.debugElement.query(By.directive(BudgetEditFormComponent))
      .componentInstance;
  }

  beforeEach(() => {
    catalogItems = [];
    ownCompositions = [];
  });

  afterEach(() => http.verify());

  it('grava a composição com o BDI escolhido', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    compositionServiceMock.calculate.and.returnValue(
      of({
        composition_id: '4805751',
        reference_base_date: '2025-04-01',
        unit_cost: '50.72',
      }),
    );

    component.compositions = [
      {
        code: '4805751',
        description: 'Roçada manual',
        referenceDate: '2025-04-01',
      } as never,
    ];

    component.openAddComposition(component.budget!.services[0]);
    const form = openForm();

    // Com um único BDI no orçamento, ele já vem escolhido.
    expect(form.compositionForm.controls.budgetBdiId.value).toBe('5');

    form.compositionForm.patchValue({
      code: '4805751',
      referenceDate: '2025-04-01',
    });
    form.addComposition();

    const unitRequest = http.expectOne((req) => req.url === COMPOSITION_URL);
    expect(unitRequest.request.params.get('generic_item__code__in')).toBe('4805751');
    expect(unitRequest.request.params.get('data_base')).toBe('2025-04-01');
    unitRequest.flush({ count: 1, next: null, previous: null, results: [{ unit: 'ha' }] });

    const request = http.expectOne(url('adicionar-composicao'));
    expect(request.request.body.budget_bdi_id).toBe(5);
    expect(request.request.body.unit).toBe('ha');
    request.flush({
      id: 8,
      label: 1,
      composition_id: '4805751',
      reference_base_date: '2025-04-01',
      factor: '1.000000',
      budget_bdi_id: 5,
    });

    expect(component.bdiName('5')).toBe('BDI padrão');
    expect(component.budget?.bdis[0].compositionCount).toBe(1);

    // Depois de gravar, o orçamento é recalculado no budget-engine.
    http
      .expectOne(url('calcular-orcamento'))
      .flush(calculated('50.72', '10144.00'));

    const composition = component.budget!.services[0].compositions[0];
    expect(composition.unitCost).toBe('50.72');
    expect(composition.totalCost).toBe('10144.00');
    expect(component.budget?.totalCost).toBe('10144.00');
  });

  describe('custos do orçamento', () => {
    const WITH_COMPOSITION = () =>
      apiBudgetFixture({
        monetary_base_date: '2017-01-01',
        services: [
          {
            id: 100,
            label: 1,
            code: 'S-01',
            description: 'Roçada manual',
            unit: 'm²',
            quantity: '200.0000',
            compositions: [
              {
                id: 8,
                label: 1,
                composition_id: '1416201',
                reference_base_date: '2023-07-01',
                factor: '0.500000',
                budget_bdi_id: null,
              },
            ],
          },
        ],
      });

    it('mostra a descrição do SICRO da data-base de referência, não o código', async () => {
      catalogItems = [
        {
          id: 1,
          code: '1416201',
          source_files: ['2017-01-01', '2023-07-01'],
          descriptions: [
            {
              id: 1,
              source_files: ['2017-01-01'],
              group: 'CO',
              description: 'Descrição antiga',
            },
            {
              id: 2,
              source_files: ['2023-07-01'],
              group: 'CO',
              description: 'Roçada manual de faixa de domínio',
            },
          ],
        },
      ];
      await setUp(WITH_COMPOSITION());
      http
        .expectOne(url('calcular-orcamento'))
        .flush(calculated('0.17', '17.00'));

      expect(component.budget?.services[0].compositions[0].description).toBe(
        'Roçada manual de faixa de domínio',
      );
    });

    it('calcula ao abrir: estrutura da data de referência e preços do orçamento', async () => {
      await setUp(WITH_COMPOSITION());

      const request = http.expectOne(url('calcular-orcamento'));
      expect(request.request.body).toEqual({
        budget_id: '10',
        project_id: '1',
        source_file_uf: 'GO',
        methodology: 'SC',
        type_system: 'ON',
        monetary_base_date: '2017-01-01',
        services: [
          {
            id: '100',
            code: 'S-01',
            description: 'Roçada manual',
            unit: 'm²',
            quantity: '200',
            compositions: [
              {
                composition_id: '1416201',
                reference_base_date: '2023-07-01',
                factor: '0.5',
                budget_bdi_id: null,
              },
            ],
          },
        ],
      });
      expect(component.isCalculatingCosts).toBeTrue();

      request.flush(calculated('0.17', '17.00'));
      detectOnPush(fixture);

      expect(component.isCalculatingCosts).toBeFalse();
      expect(component.budget?.totalCost).toBe('17.00');

      component.toggleService(component.budget!.services[0]);
      detectOnPush(fixture);

      const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
      expect(text).toContain('R$ 0,17');
      expect(text).toContain('R$ 17,00');
    });

    it('envia o BDI de cada composição e mostra o preço com BDI', async () => {
      const budget = WITH_COMPOSITION();
      budget.bdis = [LINK];
      budget.services[0].compositions[0].budget_bdi_id = 5;
      await setUp(budget);

      const request = http.expectOne(url('calcular-orcamento'));
      expect(
        request.request.body.services[0].compositions[0].budget_bdi_id,
      ).toBe('5');

      request.flush({
        calculation_id: 'c-1',
        budget: {
          total_cost: '1000.00',
          total_price: '1224.52',
          total_bdi: '224.52',
          services: [
            {
              id: '100',
              code: 'S-01',
              unit_cost: '5.00',
              total_cost: '1000.00',
              unit_price: '6.12',
              total_price: '1224.52',
              compositions: [
                {
                  composition_id: '1416201',
                  reference_base_date: '2023-07-01',
                  factor: '0.5',
                  unit_cost: '10.00',
                  total_cost: '1000.00',
                  budget_bdi_id: '5',
                  bdi_percent: '22.4524',
                  unit_price: '12.25',
                  total_price: '1224.52',
                },
              ],
            },
          ],
        },
        issues: [],
      });
      component.toggleService(component.budget!.services[0]);
      detectOnPush(fixture);

      expect(component.budget!.totalPrice).toBe('1224.52');
      const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
      expect(text).toContain('Total com BDI');
      expect(text).toContain('R$ 1.224,52');
      expect(text).toContain('R$ 224,52');
      expect(text).toContain('22,45 %');

      // Colunas: preço unitário (custo + BDI) e preço total; sem custo.
      expect(text).toContain('Preço unitário');
      expect(text).toContain('Preço total');
      expect(text).not.toContain('Custo unitário');
      expect(text).not.toContain('Custo total');
      expect(text).toContain('R$ 12,25');
      expect(text).toContain('R$ 6,12'); // serviço: 1.224,52 ÷ 200
      const bdiCell: HTMLElement = fixture.nativeElement.querySelector('[data-testid="bdi-8"]');
      expect(bdiCell.textContent?.trim()).toBe('22,45 %');
      expect(bdiCell.title).toBe(component.bdiName('5'));
    });

    it('mostra o BDI em percentual: traço sem BDI, reticências antes do cálculo', async () => {
      await setUp(WITH_COMPOSITION());
      http.expectOne(url('calcular-orcamento')).flush(calculated('0.17', '17.00'));

      expect(component.bdiPercentText({ budgetBdiId: null, bdiPercent: null })).toBe('—');
      expect(component.bdiPercentText({ budgetBdiId: '5', bdiPercent: null })).toBe('…');
      expect(component.bdiPercentText({ budgetBdiId: '5', bdiPercent: '28.4235' })).toBe('28,42 %');
    });

    it('mostra o aviso de composição sem BDI sem bloquear os custos', async () => {
      await setUp(WITH_COMPOSITION());

      const response = calculated('0.17', '17.00') as Record<string, unknown>;
      response['issues'] = [
        {
          code: 'COMPOSITION_WITHOUT_BDI',
          severity: 'WARNING',
          entity: 'CompositionItem',
          entity_id: '1416201',
          message:
            'A composição 1416201 do serviço S-01 está sem BDI: o preço é o custo direto.',
        },
      ];
      http.expectOne(url('calcular-orcamento')).flush(response);
      detectOnPush(fixture);

      expect(component.costErrors).toEqual([]);
      expect(component.costWarnings.length).toBe(1);
      expect(component.budget!.totalCost).toBe('17.00');
      expect(component.budget!.totalPrice).toBe('17.00');
      expect(fixture.nativeElement.textContent).toContain('está sem BDI');
    });

    it('mostra as falhas do cálculo e mantém os custos em branco', async () => {
      await setUp(WITH_COMPOSITION());

      http.expectOne(url('calcular-orcamento')).flush({
        calculation_id: 'c-2',
        budget: null,
        issues: [
          {
            code: 'COMPOSITION_CALCULATION_ERROR',
            severity: 'CRITICAL',
            entity: 'CompositionItem',
            entity_id: '1416201',
            message:
              'Composição 1416201 sem dados para o cálculo: insumo sem preço',
          },
        ],
      });
      detectOnPush(fixture);

      expect(component.costErrors).toEqual([
        'Composição 1416201 sem dados para o cálculo: insumo sem preço',
      ]);
      expect(component.budget?.services[0].compositions[0].unitCost).toBe('—');
      expect(
        fixture.nativeElement.querySelector('[role="alert"]').textContent,
      ).toContain('insumo sem preço');
    });

    it('trava a data-base de composição que já está no orçamento', async () => {
      await setUp(WITH_COMPOSITION());
      http
        .expectOne(url('calcular-orcamento'))
        .flush(calculated('0.17', '17.00'));

      compositionServiceMock.calculate.calls.reset();
      compositionServiceMock.calculate.and.returnValue(
        of({
          composition_id: '1416201',
          reference_base_date: '2023-07-01',
          unit_cost: '0.17',
        }),
      );

      component.openAddComposition(component.budget!.services[0]);
      let form = openForm();

      // O catálogo sugere uma data mais recente; vale a do orçamento.
      form.selectComposition({
        code: '1416201',
        description: 'Corte de barras',
        latestReferenceDate: '2025-01-01',
      });
      detectOnPush(fixture);

      const control = form.compositionForm.controls.referenceDate;
      expect(control.value).toBe('2023-07-01');
      expect(control.disabled).toBeTrue();
      expect(form.lockedReferenceDate).toBe('2023-07-01');
      expect(fixture.nativeElement.textContent).toContain(
        'já está no orçamento com esta data-base',
      );

      form.addComposition();

      expect(compositionServiceMock.calculate).toHaveBeenCalledWith(
        jasmine.objectContaining({ reference_base_date: '2023-07-01' }),
      );
      const unitRequest = http.expectOne((req) => req.url === COMPOSITION_URL);
      unitRequest.flush({ count: 1, next: null, previous: null, results: [{ unit: 'm' }] });
      const request = http.expectOne(url('adicionar-composicao'));
      expect(request.request.body.reference_base_date).toBe('2023-07-01');
      expect(request.request.body.unit).toBe('m');
      request.flush({
        id: 9,
        label: 2,
        composition_id: '1416201',
        reference_base_date: '2023-07-01',
        factor: '1.000000',
        budget_bdi_id: null,
      });
      http
        .expectOne(url('calcular-orcamento'))
        .flush(calculated('0.17', '17.00'));

      // Composição nova volta a ter a data livre.
      component.openAddComposition(component.budget!.services[0]);
      form = openForm();
      form.selectComposition({
        code: '4011209',
        description: 'Tapa buraco',
        latestReferenceDate: '2025-01-01',
      });

      const freshControl = form.compositionForm.controls.referenceDate;
      expect(freshControl.enabled).toBeTrue();
      expect(freshControl.value).toBe('2025-01-01');
      expect(form.lockedReferenceDate).toBeNull();
    });

    it('não calcula orçamento sem composições', async () => {
      await setUp();

      http.expectNone(url('calcular-orcamento'));
      expect(component.budget?.totalCost).toBe('—');
    });
  });

  describe('busca de composição', () => {
    const SICRO = (
      code: string,
      description: string,
      sourceFiles: string[] = [],
    ) => ({
      id: 1,
      code,
      source_files: sourceFiles,
      descriptions: [{ id: 1, source_files: [], group: 'CO', description }],
    });

    it('UC-19: junta as composições próprias, filtra só as próprias e grava sem prévia', fakeAsync(() => {
      ownCompositions = [
        {
          id: 4, kind: 'CO', kind_label: 'Composição', code: 'PC-0001', description: 'Calçada própria',
          unit: 'm²', unit_mass: null, active: true, team_id: null, owner_user_id: 1, in_use: false, updated_at: '',
        },
      ];
      setUpSync();
      compositionServiceMock.calculate.calls.reset();

      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      expect(form.ownCompositions.length).toBe(1);

      // Com o SICRO: a própria vem primeiro.
      form.compositionSearch.setValue('calç');
      tick(300);
      http.expectOne((req) => req.url === SEARCH_URL).flush({
        count: 1, next: null, previous: null, results: [SICRO('4011209', 'Calçada de concreto')],
      });
      expect(form.compositionSuggestions.map((item) => [item.code, !!item.own])).toEqual([
        ['PC-0001', true],
        ['4011209', false],
      ]);

      // Só próprias: não consulta o SICRO.
      form.toggleOnlyOwn(true);
      tick(300);
      http.expectNone((req) => req.url === SEARCH_URL);
      expect(form.compositionSuggestions.map((item) => item.code)).toEqual(['PC-0001']);

      form.selectComposition(form.compositionSuggestions[0]);
      form.compositionForm.controls.referenceDate.setValue('2023-07-01');
      form.addComposition();

      expect(compositionServiceMock.calculate).not.toHaveBeenCalled();
      const request = http.expectOne(url('adicionar-composicao'));
      expect(request.request.body.composition_id).toBe('PC-0001');
      expect(request.request.body.unit).toBe('m²');
      request.flush({
        id: 9, label: 2, composition_id: 'PC-0001', reference_base_date: '2023-07-01', factor: '1.000000',
        budget_bdi_id: null,
      });
      http.expectOne(url('calcular-orcamento')).flush(calculated('12.00', '120.00'));
      flushOwn();
      expect(component.budget!.services[0].compositions.at(-1)?.description).toBe('Calçada própria');
    }));

    it('busca no pricebook-engine pelo termo digitado e escolhe a composição', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.compositionSearch.setValue('tapa');
      tick(300);

      const request = http.expectOne((req) => req.url === SEARCH_URL);
      expect(request.request.params.get('search')).toBe('tapa');
      expect(request.request.params.get('descriptions__group')).toBe('CO');
      request.flush({
        count: 1,
        next: null,
        previous: null,
        results: [SICRO('4011209', 'Tapa buraco com CBUQ')],
      });

      expect(form.compositionSuggestions).toEqual([
        {
          code: '4011209',
          description: 'Tapa buraco com CBUQ',
          latestReferenceDate: null,
        },
      ]);

      form.selectComposition(form.compositionSuggestions[0]);

      expect(form.compositionForm.controls.code.value).toBe('4011209');
      expect(form.compositionSearch.value).toBe(
        '4011209 — Tapa buraco com CBUQ',
      );
      // Sem data conhecida, usa a data-base do orçamento.
      expect(form.compositionForm.controls.referenceDate.value).not.toBe(
        '',
      );
      expect(form.showCompositionSuggestions).toBeFalse();
    }));

    it('preenche a data-base mais recente em que a composição existe', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.compositionSearch.setValue('4011');
      tick(300);

      http
        .expectOne((req) => req.url === SEARCH_URL)
        .flush({
          count: 2,
          next: null,
          previous: null,
          results: [
            SICRO('4011209', 'Tapa buraco com CBUQ', [
              '2023-07-01',
              '2025-01-01',
              '2024-07-01',
            ]),
            SICRO('4011210', 'Tapa buraco com PMF', ['2022-01-01']),
          ],
        });

      expect(form.compositionSuggestions[0].latestReferenceDate).toBe(
        '2025-01-01',
      );

      form.selectComposition(form.compositionSuggestions[0]);
      expect(form.compositionForm.controls.referenceDate.value).toBe(
        '2025-01-01',
      );

      // Trocar de composição troca também a data-base sugerida.
      form.selectComposition(
        form.compositionSuggestions[1] ?? {
          code: '4011210',
          description: 'Tapa buraco com PMF',
          latestReferenceDate: '2022-01-01',
        },
      );
      expect(form.compositionForm.controls.referenceDate.value).toBe(
        '2022-01-01',
      );
    }));

    it('não busca com menos de 2 caracteres', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.compositionSearch.setValue('4');
      tick(300);

      http.expectNone((req) => req.url === SEARCH_URL);
    }));

    it('limpa a composição escolhida quando o texto muda', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.selectComposition({
        code: '4011209',
        description: 'Tapa buraco',
      });
      form.compositionSearch.setValue('4011');
      tick(300);
      http
        .expectOne((req) => req.url === SEARCH_URL)
        .flush({
          count: 0,
          next: null,
          previous: null,
          results: [],
        });

      expect(form.selectedComposition).toBeNull();
      expect(form.compositionForm.controls.code.value).toBe('');
    }));

    it('usa as composições conhecidas quando o catálogo falha', fakeAsync(() => {
      setUpSync();

      component.compositions = [
        {
          code: '4805751',
          description: 'Roçada manual',
          referenceDate: '2025-04-01',
        } as never,
      ];
      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.compositionSearch.setValue('roçada');
      tick(300);
      http
        .expectOne((req) => req.url === SEARCH_URL)
        .flush({}, { status: 502, statusText: 'Bad Gateway' });

      expect(form.compositionSearchError).toContain('Não foi possível');
      expect(form.compositionSuggestions.map((s) => s.code)).toEqual([
        '4805751',
      ]);
    }));

    it('navega pelas sugestões com o teclado e escolhe com Enter', () => {
      setUpSync();
      component.openAddComposition(component.budget!.services[0]);
      const form = openForm();
      form.compositionSuggestions = [
        { code: '1', description: 'A' },
        { code: '2', description: 'B' },
      ];
      form.showCompositionSuggestions = true;
      form.activeSuggestionIndex = 0;

      form.onCompositionSearchKeydown(
        new KeyboardEvent('keydown', { key: 'ArrowDown' }),
      );
      expect(form.activeSuggestionIndex).toBe(1);

      form.onCompositionSearchKeydown(
        new KeyboardEvent('keydown', { key: 'Enter' }),
      );
      expect(form.compositionForm.controls.code.value).toBe('2');
    });
  });

  describe('edição do orçamento (UC1)', () => {
    const COMPOSITION = {
      id: 8,
      label: 1,
      composition_id: '1416201',
      reference_base_date: '2023-07-01',
      factor: '0.500000',
      budget_bdi_id: null,
    };

    const WITH_COMPOSITION = () =>
      apiBudgetFixture({
        bdis: [LINK],
        services: [
          {
            id: 100,
            label: 1,
            code: 'S-01',
            description: 'Roçada manual',
            unit: 'm²',
            quantity: '200.0000',
            compositions: [COMPOSITION],
          },
        ],
      });

    /** Abre com uma composição e responde o cálculo inicial. */
    async function openWithComposition(): Promise<void> {
      await setUp(WITH_COMPOSITION());
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
      detectOnPush(fixture);
    }

    it('edita o serviço e recalcula com a nova quantidade', async () => {
      await openWithComposition();
      const service = component.budget!.services[0];

      component.openEditService(service);
      expect(component.serviceForm.getRawValue().code).toBe('S-01');
      component.serviceForm.patchValue({ quantity: 300 });
      component.createService();

      const request = http.expectOne(url('atualizar-servico'));
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({
        service_id: 100,
        code: 'S-01',
        description: 'Roçada manual',
        unit: 'm²',
        quantity: '300',
        group_id: null,
      });
      request.flush({
        ...WITH_COMPOSITION().services[0],
        quantity: '300.0000',
      });

      expect(service.quantity).toBe(300);
      expect(service.compositions[0].quantity).toBe(150);
      expect(component.showCreateServiceForm).toBeFalse();

      const recalc = http.expectOne(url('calcular-orcamento'));
      expect(recalc.request.body.services[0].quantity).toBe('300');
      recalc.flush(calculated('10', '1500'));
      expect(component.budget!.totalCost).toBe('1500');
    });

    it('cria grupo (UC12) e grava o serviço no grupo escolhido', async () => {
      await openWithComposition();
      const page = () => fixture.nativeElement as HTMLElement;
      // Serviços em blocos por grupo, como no plano de trabalho.
      expect(page().querySelector('[data-testid="group-none"]')?.textContent).toContain('S-01');

      component.openGroupForm();
      component.groupForm.setValue({ code: '01', description: 'Roçada' });
      component.createGroup();
      const create = http.expectOne(url('criar-grupo-servicos'));
      expect(create.request.body).toEqual({ budget_id: 10, code: '01', description: 'Roçada', position: 1 });
      create.flush({ id: 6, code: '01', description: 'Roçada', position: 1 });
      expect(component.showGroupForm).toBeFalse();
      expect(component.serviceGroups.map((group) => group.code)).toEqual(['01']);

      const service = component.budget!.services[0];
      component.openEditService(service);
      component.serviceForm.patchValue({ groupId: '6' });
      component.createService();
      const update = http.expectOne(url('atualizar-servico'));
      expect(update.request.body.group_id).toBe(6);
      update.flush({ ...WITH_COMPOSITION().services[0], group_id: 6 });
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
      detectOnPush(fixture);
      const group = page().querySelector('[data-testid="group-01"]') as HTMLElement;
      expect(group.querySelector('h3')?.textContent).toContain('01 — Roçada');
      expect(group.textContent).toContain('S-01');
      expect(page().querySelector('[data-testid="group-none"]')).toBeNull();
      expect((page().querySelector('[data-testid="service-group-S-01"]') as HTMLSelectElement).value).toBe('6');
    });

    it('muda a fonte das quantidades para a soma dos planos (UC12) e trava a quantidade', async () => {
      await openWithComposition();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('[data-testid="quantity-source-select"]');
      expect(select.value).toBe('MANUAL');

      select.value = 'WORK_PLANS';
      select.dispatchEvent(new Event('change'));
      const update = http.expectOne(url('atualizar-orcamento'));
      expect(update.request.body).toEqual({ budget_id: 10, quantity_source: 'WORK_PLANS' });
      update.flush({ ...WITH_COMPOSITION(), quantity_source: 'WORK_PLANS' });
      const reload = http.expectOne((req) => req.url === url('consultar-orcamento'));
      reload.flush({
        ...WITH_COMPOSITION(),
        quantity_source: 'WORK_PLANS',
        services: [{ ...WITH_COMPOSITION().services[0], quantity: '250.0000' }],
      });
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1250'));
      detectOnPush(fixture);

      expect(component.quantityFromPlans).toBeTrue();
      expect(component.budget!.services[0].quantity).toBe(250);
      component.openEditService(component.budget!.services[0]);
      expect(component.serviceForm.controls.quantity.disabled).toBeTrue();
    });

    it('com a soma dos planos, serviços e composições se editam no plano de trabalho', async () => {
      await setUp({ ...WITH_COMPOSITION(), quantity_source: 'WORK_PLANS' });
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
      component.expandedServiceCode = 'S-01';
      detectOnPush(fixture);
      const page: HTMLElement = fixture.nativeElement;

      expect(component.editsStructure).toBeFalse();
      // Novo grupo e novo serviço só com as quantidades digitadas no orçamento.
      expect(page.querySelector<HTMLButtonElement>('[data-testid="new-group"]')?.disabled).toBeTrue();
      expect(page.querySelector<HTMLButtonElement>('[data-testid="new-service"]')?.disabled).toBeTrue();
      expect(page.querySelector('[data-testid="add-composition-S-01"]')).toBeNull();
      expect(page.querySelector('[data-testid="quantity-input-S-01"]')).toBeNull();
      expect(page.querySelector('[aria-label="Editar serviço S-01"]')).toBeNull();
      expect(page.querySelector('[aria-label="Excluir serviço S-01"]')).toBeNull();
      expect(page.querySelector('[aria-label^="Editar composição"]')).toBeNull();
      expect(page.querySelector('[aria-label^="Remover composição"]')).toBeNull();
      expect(page.querySelector('[data-testid="structure-in-plans"] a')?.getAttribute('href')).toBe(
        '/orcamentos/10/planos-trabalho',
      );
    });

    it('digita a quantidade do serviço na tabela e grava com o botão', async () => {
      await openWithComposition();
      detectOnPush(fixture);
      const page: HTMLElement = fixture.nativeElement;
      const input = page.querySelector('[data-testid="quantity-input-S-01"]') as HTMLInputElement;
      expect(input.value).toBe('200');
      const save = () => page.querySelector('[data-testid="save-quantities"]') as HTMLButtonElement;
      expect(save().disabled).toBeTrue();
      // Só se digita depois do ícone de editar do serviço.
      expect(input.disabled).toBeTrue();
      (page.querySelector('[aria-label="Editar serviço S-01"]') as HTMLButtonElement).click();
      detectOnPush(fixture);
      expect(input.disabled).toBeFalse();
      expect(component.serviceForm.controls.quantity.disabled).toBeTrue(); // a quantidade fica na linha

      input.value = 'abc';
      input.dispatchEvent(new Event('input'));
      detectOnPush(fixture);
      expect(input.classList).toContain('invalid');
      expect(save().disabled).toBeTrue();

      input.value = '300,5';
      input.dispatchEvent(new Event('input'));
      detectOnPush(fixture);
      expect(save().disabled).toBeFalse();
      save().click();

      const request = http.expectOne(url('atualizar-servico'));
      expect(request.request.body).toEqual(jasmine.objectContaining({ service_id: 100, quantity: '300.5', group_id: null }));
      request.flush({ ...WITH_COMPOSITION().services[0], quantity: '300.5000' });
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1502.5'));
      detectOnPush(fixture);
      expect(component.budget!.services[0].quantity).toBe(300.5);
      expect(component.quantitiesDirty).toBeFalse();
    });

    it('com as quantidades digitadas, os links ficam no orçamento', async () => {
      await openWithComposition();
      component.expandedServiceCode = 'S-01';
      detectOnPush(fixture);
      const page: HTMLElement = fixture.nativeElement;

      expect(component.editsStructure).toBeTrue();
      // Ações em ícones (nome em aria-label), como no plano de trabalho.
      expect(page.querySelector('[data-testid="add-composition-S-01"] app-icon')).not.toBeNull();
      expect(page.querySelector('[aria-label="Editar serviço S-01"]')).not.toBeNull();
      expect(page.querySelector('[aria-label^="Editar composição"]')).not.toBeNull();
      expect(page.querySelector('[aria-label^="Remover composição"]')).not.toBeNull();
      expect(page.querySelector('[data-testid="composition-8"] a')?.getAttribute('href')).toBe(
        '/orcamentos/10/composicoes/1416201?servico=' + component.budget!.services[0].id,
      );
      expect(page.querySelector('[data-testid="structure-in-plans"]')).toBeNull();
    });

    it('cancelar a troca da fonte das quantidades volta o seletor', async () => {
      await openWithComposition();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(false));
      const select: HTMLSelectElement = fixture.nativeElement.querySelector('[data-testid="quantity-source-select"]');
      select.value = 'WORK_PLANS';
      select.dispatchEvent(new Event('change'));
      expect(select.value).toBe('MANUAL');
      expect(component.quantitySource).toBe('MANUAL');
    });

    it('exclui o serviço após confirmação', async () => {
      await setUp();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));

      component.deleteService(component.budget!.services[0]);

      const request = http.expectOne(
        (req) => req.url === url('excluir-servico'),
      );
      expect(request.request.method).toBe('DELETE');
      expect(request.request.params.get('service_id')).toBe('100');
      request.flush(null);

      expect(component.budget!.services.length).toBe(0);
    });

    it('não exclui o serviço sem confirmação', async () => {
      await setUp();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(false));

      component.deleteService(component.budget!.services[0]);

      http.expectNone((req) => req.url === url('excluir-servico'));
      expect(component.budget!.services.length).toBe(1);
    });

    it('na edição, BDI e proporção ficam nas próprias colunas e o BDI aparece em percentual', async () => {
      await openWithComposition();
      const service = component.budget!.services[0];
      const composition = service.compositions[0];
      component.budget!.bdis = [{ id: '5', bdiId: 3, name: 'BDI padrão', slug: 'bdi-padrao', bdiPercent: '28.4235', compositionCount: 1 }];
      component.expandedServiceCode = service.code;
      component.openEditComposition(composition);
      detectOnPush(fixture);

      const select = fixture.nativeElement.querySelector(`[data-testid="edit-bdi-${composition.id}"]`) as HTMLSelectElement;
      expect(select).not.toBeNull();
      const options = Array.from(select.options).map((option) => option.textContent?.trim());
      expect(options).toEqual(['Sem BDI', '28,42 %']);
      // A proporção fica na coluna dela, fora da coluna dos botões.
      const factor = fixture.nativeElement.querySelector(`[data-testid="edit-factor-${composition.id}"]`) as HTMLElement;
      expect(factor.closest('td')?.querySelector('.structure-cell')).toBeNull();
      expect(component.bdiOptionLabel({ name: 'Sem parcelas', bdiPercent: null })).toBe('Sem parcelas');
    });

    it('altera fator e BDI da composição e recalcula', async () => {
      await openWithComposition();
      const service = component.budget!.services[0];
      const composition = service.compositions[0];

      component.openEditComposition(composition);
      component.compositionEditForm.setValue({ factor: 2, budgetBdiId: '5' });
      component.saveComposition(service);

      const request = http.expectOne(url('atualizar-composicao-orcamento'));
      expect(request.request.body).toEqual({
        budget_composition_id: 8,
        factor: '2',
        budget_bdi_id: 5,
      });
      request.flush({ ...COMPOSITION, factor: '2.000000', budget_bdi_id: 5 });
      expect(component.budget!.services[0].compositions[0].code).toBe(
        '1416201',
      );

      expect(composition.factor).toBe(2);
      expect(composition.quantity).toBe(400);
      expect(composition.budgetBdiId).toBe('5');
      expect(component.budget!.bdis[0].compositionCount).toBe(1);
      expect(component.editingComposition).toBeNull();

      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '4000'));
    });

    it('marca e desmarca o FIT da composição (padrão sem FIT) e recalcula', async () => {
      await openWithComposition();
      const service = component.budget!.services[0];
      const composition = service.compositions[0];
      expect(composition.fitApplies).toBeFalse();

      component.toggleFit(service, composition, true);

      const request = http.expectOne(url('atualizar-composicao-orcamento'));
      expect(request.request.body).toEqual({ budget_composition_id: 8, fit_applies: true });
      request.flush({ ...COMPOSITION, fit_applies: true });
      expect(composition.fitApplies).toBeTrue();
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));

      component.toggleFit(service, composition, false);
      const unmark = http.expectOne(url('atualizar-composicao-orcamento'));
      expect(unmark.request.body.fit_applies).toBeFalse();
      unmark.flush({ ...COMPOSITION, fit_applies: false });
      expect(composition.fitApplies).toBeFalse();
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
    });

    it('tira o BDI da composição enviando null', async () => {
      await openWithComposition();
      const service = component.budget!.services[0];
      const composition = service.compositions[0];
      composition.budgetBdiId = '5';

      component.openEditComposition(composition);
      component.compositionEditForm.patchValue({ budgetBdiId: '' });
      component.saveComposition(service);

      const request = http.expectOne(url('atualizar-composicao-orcamento'));
      expect(request.request.body.budget_bdi_id).toBeNull();
      request.flush({ ...COMPOSITION, budget_bdi_id: null });

      expect(composition.budgetBdiId).toBeNull();
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
    });

    it('remove a composição e limpa o total quando não sobra nenhuma', async () => {
      await openWithComposition();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
      const service = component.budget!.services[0];

      component.removeComposition(service, service.compositions[0]);

      const request = http.expectOne(
        (req) => req.url === url('remover-composicao'),
      );
      expect(request.request.params.get('budget_composition_id')).toBe('8');
      request.flush(null);

      expect(component.budget!.services[0].compositions.length).toBe(0);
      expect(component.budget!.totalCost).toBe('—');
      http.expectNone(url('calcular-orcamento'));
    });

    it('mostra a recusa do budget-engine', async () => {
      await setUp();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));

      component.deleteService(component.budget!.services[0]);
      http
        .expectOne((req) => req.url === url('excluir-servico'))
        .flush(
          { detail: 'Orçamento finalizado não pode ser alterado.' },
          { status: 409, statusText: 'Conflict' },
        );
      detectOnPush(fixture);

      expect(component.contentError).toContain('finalizado');
      expect(component.budget!.services.length).toBe(1);
    });

    it('ativa o orçamento rascunho', async () => {
      await setUp();
      expect(component.nextStatuses).toEqual(['ACTIVE']);

      component.changeStatus('ACTIVE');

      const request = http.expectOne(url('atualizar-orcamento'));
      expect(request.request.body).toEqual({ budget_id: 10, status: 'ACTIVE' });
      request.flush(apiBudgetFixture({ status: 'ACTIVE' }));
      detectOnPush(fixture);

      expect(component.budget!.status).toBe('ACTIVE');
      expect(component.nextStatuses).toEqual(['DRAFT', 'FINALIZED']);
      expect(fixture.nativeElement.textContent).toContain('Ativo');
    });

    it('pede confirmação antes de finalizar', async () => {
      await setUp(apiBudgetFixture({ status: 'ACTIVE' }));
      const confirm = spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(false));

      component.changeStatus('FINALIZED');
      http.expectNone(url('atualizar-orcamento'));

      confirm.and.returnValue(of(true));
      component.changeStatus('FINALIZED');
      // 13, passo 3: finaliza pela finalização e recarrega o orçamento.
      http.expectNone(url('atualizar-orcamento'));
      const finalize = http.expectOne(url('finalizar-orcamento'));
      expect(finalize.request.body).toEqual({ budget_id: 10 });
      finalize.flush({ budget_id: 10, budget_status: 'FINALIZED', finalization: null });
      http.expectOne((request) => request.url === url('consultar-orcamento')).flush(
        apiBudgetFixture({
          status: 'FINALIZED',
          finalization: {
            finalized_at: '2026-12-18T14:55:10Z',
            finalized_by_user_id: 1,
            total_cost_before: '1139.88',
            total_cost: '1139.88',
            total_price: '1395.81',
            input_values_copied: 8,
            structures_copied: 6,
            missing_structures: [],
            plans: [1],
          },
        } as never),
      );
      detectOnPush(fixture);

      expect(component.isFinalized).toBeTrue();
      // Reabrir fica disponível (sem usuário: o gateway confere).
      expect(component.nextStatuses).toEqual(['ACTIVE']);
      expect(component.statusActionLabel('ACTIVE')).toBe('Reabrir orçamento');
      const notice = fixture.nativeElement.querySelector('[data-testid="budget-finalization"]');
      expect(notice?.textContent).toContain('Finalizado em 18/12/2026');
      expect(notice?.textContent).toContain('8 valor(es) de insumo');
      expect(fixture.nativeElement.textContent).not.toContain('+ Novo serviço');
      expect(fixture.nativeElement.textContent).not.toContain('Editar dados');

      // Reabrir: confirma, apaga as cópias e volta a ativo.
      component.changeStatus('ACTIVE');
      http.expectNone(url('atualizar-orcamento'));
      http.expectOne((request) => request.url === url('reabrir-orcamento')).flush({ budget_id: 10, budget_status: 'ACTIVE', finalization: null });
      http
        .expectOne((request) => request.url === url('consultar-orcamento'))
        .flush(apiBudgetFixture({ status: 'ACTIVE' }));
      detectOnPush(fixture);
      expect(component.isFinalized).toBeFalse();
      expect(fixture.nativeElement.querySelector('[data-testid="budget-finalization"]')).toBeNull();
    });

    it('edita a base de preços do rascunho e recalcula', async () => {
      await openWithComposition();

      component.openEditBudget();
      const form = openEditForm();
      form.form.patchValue({ monetaryBaseDate: '2026-10-01' });
      form.submit();

      const request = http.expectOne(url('atualizar-orcamento'));
      expect(request.request.body).toEqual({
        budget_id: 10,
        description: 'Conservação rotineira 2027',
        source_file_uf: 'GO',
        monetary_base_date: '2026-10-01',
        methodology: 'SC',
        type_system: 'ON',
      });
      request.flush({
        ...WITH_COMPOSITION(),
        monetary_base_date: '2026-10-01',
      });

      expect(component.showEditBudgetForm).toBeFalse();
      const recalc = http.expectOne(url('calcular-orcamento'));
      expect(recalc.request.body.monetary_base_date).toBe('2026-10-01');
      recalc.flush(calculated('12', '1200'));
    });

    it('com o orçamento ativo, envia só a descrição', async () => {
      await setUp(apiBudgetFixture({ status: 'ACTIVE' }));
      component.openEditBudget();
      const form = openEditForm();
      component.openEditBudget();
      expect(
        form.form.controls.sourceFileUf.disabled,
      ).toBeTrue();
      form.form.patchValue({ description: 'Nova descrição' });
      form.submit();

      const request = http.expectOne(url('atualizar-orcamento'));
      expect(request.request.body).toEqual({
        budget_id: 10,
        description: 'Nova descrição',
      });
      request.flush(
        apiBudgetFixture({ status: 'ACTIVE', description: 'Nova descrição' }),
      );

      expect(component.budget!.description).toBe('Nova descrição');
    });

    it('exclui o orçamento rascunho e volta ao projeto', async () => {
      await setUp();
      spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(
        true,
      );

      component.deleteBudget();

      const request = http.expectOne(
        (req) => req.url === url('excluir-orcamento'),
      );
      expect(request.request.params.get('budget_id')).toBe('10');
      request.flush(null);

      expect(navigate).toHaveBeenCalledWith(['/projetos', '1']);
    });
  });
});

describe('latestIsoDate', () => {
  it('devolve a data mais recente e ignora valores inválidos', () => {
    expect(
      latestIsoDate(['2023-07-01', '2025-01-01', 'xx', '2024-07-01']),
    ).toBe('2025-01-01');
  });

  it('devolve null sem datas', () => {
    expect(latestIsoDate([])).toBeNull();
    expect(latestIsoDate(undefined)).toBeNull();
  });
});
