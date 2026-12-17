import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting
} from '@angular/common/http/testing';
import { of } from 'rxjs';

import { BudgetPageComponent, latestIsoDate } from './budget-page.component';
import { CompositionService } from '../../../core/integrations/composition/composition.service';
import { integrationUrl } from '../../../core/api/api-url';
import { apiBudgetFixture } from '../../../core/integrations/budget/budget-api.fixtures';
import { ApiBudgetBdi } from '../../../core/integrations/budget/budget-api.models';
import { SicroItem } from '../../../models/sicro.models';

const url = (operation: string) =>
  integrationUrl('budget-engine', operation);

const SEARCH_URL = integrationUrl('pricebook-engine', 'buscar-itens');

const LINK: ApiBudgetBdi = {
  id: 5,
  bdi_id: 3,
  bdi_name: 'BDI padrão',
  bdi_slug: 'bdi-padrao',
  composition_count: 0,
  created_at: '2026-12-11T10:00:00Z'
};

const CATALOG = [
  { id: 3, name: 'BDI padrão', slug: 'bdi-padrao', method: { id: 1, method: 'SICRO' }, observation: '', quotas: [] },
  { id: 4, name: 'BDI reduzido', slug: 'bdi-reduzido', method: { id: 1, method: 'SICRO' }, observation: '', quotas: [] }
];

/** Resposta do calcular-orcamento com um serviço e uma composição. */
const calculated = (unitCost: string, totalCost: string) => ({
  calculation_id: 'c-1',
  budget: {
    total_cost: totalCost,
    services: [{
      id: '100',
      code: 'S-01',
      unit_cost: '0',
      total_cost: totalCost,
      compositions: [{
        composition_id: 'x',
        reference_base_date: '2023-07-01',
        factor: '1',
        unit_cost: unitCost,
        total_cost: totalCost
      }]
    }]
  },
  issues: []
});

/** Itens que o catálogo devolve às descrições das composições (code__in). */
let catalogItems: SicroItem[] = [];

describe('BudgetPageComponent', () => {
  let component: BudgetPageComponent;
  let fixture: ComponentFixture<BudgetPageComponent>;
  let http: HttpTestingController;

  const compositionServiceMock = {
    calculate: jasmine.createSpy('calculate'),
    calculateDetail: jasmine.createSpy('calculateDetail')
  };

  async function setUp(
    budget = apiBudgetFixture(),
    queryParams: Record<string, string> = {}
  ): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '10' }),
              queryParamMap: convertToParamMap(queryParams)
            }
          }
        },
        { provide: CompositionService, useValue: compositionServiceMock }
      ]
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    http.expectOne(req => req.url === url('consultar-orcamento')).flush(budget);
    http.expectOne(url('listar-bdis')).flush(CATALOG);
    flushDescriptions();
    fixture.detectChanges();
  }

  /** Igual a setUp, para uso dentro de fakeAsync. */
  function setUpSync(budget = apiBudgetFixture()): void {
    TestBed.configureTestingModule({
      imports: [BudgetPageComponent],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ id: '10' }),
              queryParamMap: convertToParamMap({})
            }
          }
        },
        { provide: CompositionService, useValue: compositionServiceMock }
      ]
    });

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    http.expectOne(req => req.url === url('consultar-orcamento')).flush(budget);
    http.expectOne(url('listar-bdis')).flush(CATALOG);
    flushDescriptions();
    fixture.detectChanges();
  }

  function flushDescriptions(): void {
    http
      .match(req => req.url === SEARCH_URL && req.params.has('code__in'))
      .forEach(request => request.flush({ count: catalogItems.length, next: null, previous: null, results: catalogItems }));
  }

  beforeEach(() => (catalogItems = []));

  afterEach(() => http.verify());

  it('oferece só os BDIs cadastrados que ainda não estão no orçamento', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    expect(component.unlinkedBdis.map(bdi => bdi.id)).toEqual([4]);
    expect(fixture.nativeElement.textContent).toContain('BDI padrão');
  });

  it('vincula um BDI ao orçamento', async () => {
    await setUp();

    expect(fixture.nativeElement.textContent).toContain('Nenhum BDI vinculado');

    component.bdiToLink.setValue(3);
    component.linkBdi();

    const request = http.expectOne(url('vincular-bdi-orcamento'));
    expect(request.request.body).toEqual({ budget_id: 10, bdi_id: 3 });
    request.flush(LINK);
    fixture.detectChanges();

    expect(component.budget?.bdis.map(link => link.id)).toEqual(['5']);
    expect(component.bdiToLink.value).toBeNull();
    expect(component.unlinkedBdis.map(bdi => bdi.id)).toEqual([4]);
  });

  it('vincula automaticamente o BDI criado na tela de BDI (?bdi=)', async () => {
    await setUp(apiBudgetFixture(), { bdi: '3' });

    const request = http.expectOne(url('vincular-bdi-orcamento'));
    expect(request.request.body).toEqual({ budget_id: 10, bdi_id: 3 });
    request.flush(LINK);
    fixture.detectChanges();

    expect(component.budget?.bdis.map(link => link.bdiId)).toEqual([3]);
    expect(component.bdiNotice).toContain('BDI padrão');
  });

  it('não revincula BDI que já está no orçamento ao voltar da tela de BDI', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }), { bdi: '3' });

    http.expectNone(url('vincular-bdi-orcamento'));
    expect(component.bdiNotice).toBeNull();
  });

  it('abre a tela de BDI com o orçamento de origem', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    const links: HTMLAnchorElement[] =
      Array.from(fixture.nativeElement.querySelectorAll('a'));

    const hrefs = links.map(link => link.getAttribute('href'));

    expect(hrefs).toContain('/bdi?novo=1&orcamento=10');
    expect(hrefs).toContain('/bdi/3?orcamento=10');
  });

  it('mostra a recusa ao desvincular BDI usado', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    component.unlinkBdi(component.budget!.bdis[0]);

    http
      .expectOne(req => req.url === url('desvincular-bdi-orcamento'))
      .flush(
        { detail: 'O BDI é usado por composições do orçamento.' },
        { status: 409, statusText: 'Conflict' }
      );

    expect(component.bdiError).toContain('usado por composições');
    expect(component.budget?.bdis.length).toBe(1);
  });

  it('grava a composição com o BDI escolhido', async () => {
    await setUp(apiBudgetFixture({ bdis: [LINK] }));

    compositionServiceMock.calculate.and.returnValue(of({
      composition_id: '4805751',
      reference_base_date: '2025-04-01',
      unit_cost: '50.72'
    }));

    component.compositions = [
      { code: '4805751', description: 'Roçada manual', referenceDate: '2025-04-01' } as never
    ];

    component.openAddComposition(component.budget!.services[0]);

    // Com um único BDI no orçamento, ele já vem escolhido.
    expect(component.compositionForm.controls.budgetBdiId.value).toBe('5');

    component.compositionForm.patchValue({ code: '4805751', referenceDate: '2025-04-01' });
    component.addComposition();

    const request = http.expectOne(url('adicionar-composicao'));
    expect(request.request.body.budget_bdi_id).toBe(5);
    request.flush({
      id: 8,
      label: 1,
      composition_id: '4805751',
      reference_base_date: '2025-04-01',
      factor: '1.000000',
      budget_bdi_id: 5
    });

    expect(component.bdiName('5')).toBe('BDI padrão');
    expect(component.budget?.bdis[0].compositionCount).toBe(1);

    // Depois de gravar, o orçamento é recalculado no budget-engine.
    http.expectOne(url('calcular-orcamento')).flush(calculated('50.72', '10144.00'));

    const composition = component.budget!.services[0].compositions[0];
    expect(composition.unitCost).toBe('50.72');
    expect(composition.totalCost).toBe('10144.00');
    expect(component.budget?.totalCost).toBe('10144.00');
  });

  describe('custos do orçamento', () => {

    const WITH_COMPOSITION = () => apiBudgetFixture({
      monetary_base_date: '2017-01-01',
      services: [{
        id: 100,
        label: 1,
        code: 'S-01',
        description: 'Roçada manual',
        unit: 'm²',
        quantity: '200.0000',
        compositions: [{
          id: 8,
          label: 1,
          composition_id: '1416201',
          reference_base_date: '2023-07-01',
          factor: '0.500000',
          budget_bdi_id: null
        }]
      }]
    });

    it('mostra a descrição do SICRO da data-base de referência, não o código', async () => {
      catalogItems = [{
        id: 1,
        code: '1416201',
        source_files: ['2017-01-01', '2023-07-01'],
        descriptions: [
          { id: 1, source_files: ['2017-01-01'], group: 'CO', description: 'Descrição antiga' },
          { id: 2, source_files: ['2023-07-01'], group: 'CO', description: 'Roçada manual de faixa de domínio' }
        ]
      }];
      await setUp(WITH_COMPOSITION());
      http.expectOne(url('calcular-orcamento')).flush(calculated('0.17', '17.00'));

      expect(component.budget?.services[0].compositions[0].description)
        .toBe('Roçada manual de faixa de domínio');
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
        services: [{
          id: '100',
          code: 'S-01',
          description: 'Roçada manual',
          unit: 'm²',
          quantity: '200',
          compositions: [{
            composition_id: '1416201',
            reference_base_date: '2023-07-01',
            factor: '0.5',
            budget_bdi_id: null
          }]
        }]
      });
      expect(component.isCalculatingCosts).toBeTrue();

      request.flush(calculated('0.17', '17.00'));
      fixture.detectChanges();

      expect(component.isCalculatingCosts).toBeFalse();
      expect(component.budget?.totalCost).toBe('17.00');

      component.toggleService(component.budget!.services[0]);
      fixture.detectChanges();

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
      expect(request.request.body.services[0].compositions[0].budget_bdi_id).toBe('5');

      request.flush({
        calculation_id: 'c-1',
        budget: {
          total_cost: '1000.00',
          total_price: '1224.52',
          total_bdi: '224.52',
          services: [{
            id: '100',
            code: 'S-01',
            unit_cost: '5.00',
            total_cost: '1000.00',
            unit_price: '6.12',
            total_price: '1224.52',
            compositions: [{
              composition_id: '1416201',
              reference_base_date: '2023-07-01',
              factor: '0.5',
              unit_cost: '10.00',
              total_cost: '1000.00',
              budget_bdi_id: '5',
              bdi_percent: '22.4524',
              unit_price: '12.25',
              total_price: '1224.52'
            }]
          }]
        },
        issues: []
      });
      component.toggleService(component.budget!.services[0]);
      fixture.detectChanges();

      expect(component.budget!.totalPrice).toBe('1224.52');
      const text = fixture.nativeElement.textContent.replace(/\s+/g, ' ');
      expect(text).toContain('Total com BDI');
      expect(text).toContain('R$ 1.224,52');
      expect(text).toContain('R$ 224,52');
      expect(text).toContain('22,45 %');
    });

    it('mostra o aviso de composição sem BDI sem bloquear os custos', async () => {
      await setUp(WITH_COMPOSITION());

      const response = calculated('0.17', '17.00') as Record<string, unknown>;
      response['issues'] = [{
        code: 'COMPOSITION_WITHOUT_BDI',
        severity: 'WARNING',
        entity: 'CompositionItem',
        entity_id: '1416201',
        message: 'A composição 1416201 do serviço S-01 está sem BDI: o preço é o custo direto.'
      }];
      http.expectOne(url('calcular-orcamento')).flush(response);
      fixture.detectChanges();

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
        issues: [{
          code: 'COMPOSITION_CALCULATION_ERROR',
          severity: 'CRITICAL',
          entity: 'CompositionItem',
          entity_id: '1416201',
          message: 'Composição 1416201 sem dados para o cálculo: insumo sem preço'
        }]
      });
      fixture.detectChanges();

      expect(component.costErrors).toEqual([
        'Composição 1416201 sem dados para o cálculo: insumo sem preço'
      ]);
      expect(component.budget?.services[0].compositions[0].unitCost).toBe('—');
      expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
        .toContain('insumo sem preço');
    });

    it('trava a data-base de composição que já está no orçamento', async () => {
      await setUp(WITH_COMPOSITION());
      http.expectOne(url('calcular-orcamento')).flush(calculated('0.17', '17.00'));

      compositionServiceMock.calculate.calls.reset();
      compositionServiceMock.calculate.and.returnValue(of({
        composition_id: '1416201',
        reference_base_date: '2023-07-01',
        unit_cost: '0.17'
      }));

      component.openAddComposition(component.budget!.services[0]);

      // O catálogo sugere uma data mais recente; vale a do orçamento.
      component.selectComposition({
        code: '1416201',
        description: 'Corte de barras',
        latestReferenceDate: '2025-01-01'
      });
      fixture.detectChanges();

      const control = component.compositionForm.controls.referenceDate;
      expect(control.value).toBe('2023-07-01');
      expect(control.disabled).toBeTrue();
      expect(component.lockedReferenceDate).toBe('2023-07-01');
      expect(fixture.nativeElement.textContent)
        .toContain('já está no orçamento com esta data-base');

      component.addComposition();

      expect(compositionServiceMock.calculate).toHaveBeenCalledWith(
        jasmine.objectContaining({ reference_base_date: '2023-07-01' })
      );
      const request = http.expectOne(url('adicionar-composicao'));
      expect(request.request.body.reference_base_date).toBe('2023-07-01');
      request.flush({
        id: 9, label: 2, composition_id: '1416201',
        reference_base_date: '2023-07-01', factor: '1.000000', budget_bdi_id: null
      });
      http.expectOne(url('calcular-orcamento')).flush(calculated('0.17', '17.00'));

      // Composição nova volta a ter a data livre.
      component.openAddComposition(component.budget!.services[0]);
      component.selectComposition({
        code: '4011209',
        description: 'Tapa buraco',
        latestReferenceDate: '2025-01-01'
      });

      expect(control.enabled).toBeTrue();
      expect(control.value).toBe('2025-01-01');
      expect(component.lockedReferenceDate).toBeNull();
    });

    it('não calcula orçamento sem composições', async () => {
      await setUp();

      http.expectNone(url('calcular-orcamento'));
      expect(component.budget?.totalCost).toBe('—');
    });
  });

  describe('busca de composição', () => {

    const SICRO = (code: string, description: string, sourceFiles: string[] = []) => ({
      id: 1,
      code,
      source_files: sourceFiles,
      descriptions: [{ id: 1, source_files: [], group: 'CO', description }]
    });

    it('busca no pricebook-engine pelo termo digitado e escolhe a composição', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      component.compositionSearch.setValue('tapa');
      tick(300);

      const request = http.expectOne(req => req.url === SEARCH_URL);
      expect(request.request.params.get('search')).toBe('tapa');
      expect(request.request.params.get('descriptions__group')).toBe('CO');
      request.flush({
        count: 1, next: null, previous: null,
        results: [SICRO('4011209', 'Tapa buraco com CBUQ')]
      });

      expect(component.compositionSuggestions).toEqual([
        { code: '4011209', description: 'Tapa buraco com CBUQ', latestReferenceDate: null }
      ]);

      component.selectComposition(component.compositionSuggestions[0]);

      expect(component.compositionForm.controls.code.value).toBe('4011209');
      expect(component.compositionSearch.value).toBe('4011209 — Tapa buraco com CBUQ');
      // Sem data conhecida, usa a data-base do orçamento.
      expect(component.compositionForm.controls.referenceDate.value).not.toBe('');
      expect(component.showCompositionSuggestions).toBeFalse();
    }));

    it('preenche a data-base mais recente em que a composição existe', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      component.compositionSearch.setValue('4011');
      tick(300);

      http.expectOne(req => req.url === SEARCH_URL).flush({
        count: 2, next: null, previous: null,
        results: [
          SICRO('4011209', 'Tapa buraco com CBUQ', ['2023-07-01', '2025-01-01', '2024-07-01']),
          SICRO('4011210', 'Tapa buraco com PMF', ['2022-01-01'])
        ]
      });

      expect(component.compositionSuggestions[0].latestReferenceDate).toBe('2025-01-01');

      component.selectComposition(component.compositionSuggestions[0]);
      expect(component.compositionForm.controls.referenceDate.value).toBe('2025-01-01');

      // Trocar de composição troca também a data-base sugerida.
      component.selectComposition(component.compositionSuggestions[1] ?? {
        code: '4011210', description: 'Tapa buraco com PMF', latestReferenceDate: '2022-01-01'
      });
      expect(component.compositionForm.controls.referenceDate.value).toBe('2022-01-01');
    }));

    it('não busca com menos de 2 caracteres', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      component.compositionSearch.setValue('4');
      tick(300);

      http.expectNone(req => req.url === SEARCH_URL);
    }));

    it('limpa a composição escolhida quando o texto muda', fakeAsync(() => {
      setUpSync();

      component.openAddComposition(component.budget!.services[0]);
      component.selectComposition({ code: '4011209', description: 'Tapa buraco' });
      component.compositionSearch.setValue('4011');
      tick(300);
      http.expectOne(req => req.url === SEARCH_URL).flush({
        count: 0, next: null, previous: null, results: []
      });

      expect(component.selectedComposition).toBeNull();
      expect(component.compositionForm.controls.code.value).toBe('');
    }));

    it('usa as composições conhecidas quando o catálogo falha', fakeAsync(() => {
      setUpSync();

      component.compositions = [
        { code: '4805751', description: 'Roçada manual', referenceDate: '2025-04-01' } as never
      ];
      component.openAddComposition(component.budget!.services[0]);
      component.compositionSearch.setValue('roçada');
      tick(300);
      http.expectOne(req => req.url === SEARCH_URL)
        .flush({}, { status: 502, statusText: 'Bad Gateway' });

      expect(component.compositionSearchError).toContain('Não foi possível');
      expect(component.compositionSuggestions.map(s => s.code)).toEqual(['4805751']);
    }));

    it('navega pelas sugestões com o teclado e escolhe com Enter', () => {
      setUpSync();
      component.openAddComposition(component.budget!.services[0]);
      component.compositionSuggestions = [
        { code: '1', description: 'A' },
        { code: '2', description: 'B' }
      ];
      component.showCompositionSuggestions = true;
      component.activeSuggestionIndex = 0;

      component.onCompositionSearchKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
      expect(component.activeSuggestionIndex).toBe(1);

      component.onCompositionSearchKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
      expect(component.compositionForm.controls.code.value).toBe('2');
    });

  });

  describe('edição do orçamento (UC1)', () => {

    const COMPOSITION = {
      id: 8,
      label: 1,
      composition_id: '1416201',
      reference_base_date: '2023-07-01',
      factor: '0.500000',
      budget_bdi_id: null
    };

    const WITH_COMPOSITION = () => apiBudgetFixture({
      bdis: [LINK],
      services: [{
        id: 100,
        label: 1,
        code: 'S-01',
        description: 'Roçada manual',
        unit: 'm²',
        quantity: '200.0000',
        compositions: [COMPOSITION]
      }]
    });

    /** Abre com uma composição e responde o cálculo inicial. */
    async function openWithComposition(): Promise<void> {
      await setUp(WITH_COMPOSITION());
      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '1000'));
      fixture.detectChanges();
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
        quantity: '300'
      });
      request.flush({ ...WITH_COMPOSITION().services[0], quantity: '300.0000' });

      expect(service.quantity).toBe(300);
      expect(service.compositions[0].quantity).toBe(150);
      expect(component.showCreateServiceForm).toBeFalse();

      const recalc = http.expectOne(url('calcular-orcamento'));
      expect(recalc.request.body.services[0].quantity).toBe('300');
      recalc.flush(calculated('10', '1500'));
      expect(component.budget!.totalCost).toBe('1500');
    });

    it('exclui o serviço após confirmação', async () => {
      await setUp();
      spyOn(window, 'confirm').and.returnValue(true);

      component.deleteService(component.budget!.services[0]);

      const request = http.expectOne(req => req.url === url('excluir-servico'));
      expect(request.request.method).toBe('DELETE');
      expect(request.request.params.get('service_id')).toBe('100');
      request.flush(null);

      expect(component.budget!.services.length).toBe(0);
    });

    it('não exclui o serviço sem confirmação', async () => {
      await setUp();
      spyOn(window, 'confirm').and.returnValue(false);

      component.deleteService(component.budget!.services[0]);

      http.expectNone(req => req.url === url('excluir-servico'));
      expect(component.budget!.services.length).toBe(1);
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
        budget_bdi_id: 5
      });
      request.flush({ ...COMPOSITION, factor: '2.000000', budget_bdi_id: 5 });
      expect(component.budget!.services[0].compositions[0].code).toBe('1416201');

      expect(composition.factor).toBe(2);
      expect(composition.quantity).toBe(400);
      expect(composition.budgetBdiId).toBe('5');
      expect(component.budget!.bdis[0].compositionCount).toBe(1);
      expect(component.editingComposition).toBeNull();

      http.expectOne(url('calcular-orcamento')).flush(calculated('10', '4000'));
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
      spyOn(window, 'confirm').and.returnValue(true);
      const service = component.budget!.services[0];

      component.removeComposition(service, service.compositions[0]);

      const request = http.expectOne(req => req.url === url('remover-composicao'));
      expect(request.request.params.get('budget_composition_id')).toBe('8');
      request.flush(null);

      expect(component.budget!.services[0].compositions.length).toBe(0);
      expect(component.budget!.totalCost).toBe('—');
      http.expectNone(url('calcular-orcamento'));
    });

    it('mostra a recusa do budget-engine', async () => {
      await setUp();
      spyOn(window, 'confirm').and.returnValue(true);

      component.deleteService(component.budget!.services[0]);
      http.expectOne(req => req.url === url('excluir-servico')).flush(
        { detail: 'Orçamento finalizado não pode ser alterado.' },
        { status: 409, statusText: 'Conflict' }
      );
      fixture.detectChanges();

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
      fixture.detectChanges();

      expect(component.budget!.status).toBe('ACTIVE');
      expect(component.nextStatuses).toEqual(['DRAFT', 'FINALIZED']);
      expect(fixture.nativeElement.textContent).toContain('Ativo');
    });

    it('pede confirmação antes de finalizar', async () => {
      await setUp(apiBudgetFixture({ status: 'ACTIVE' }));
      const confirm = spyOn(window, 'confirm').and.returnValue(false);

      component.changeStatus('FINALIZED');
      http.expectNone(url('atualizar-orcamento'));

      confirm.and.returnValue(true);
      component.changeStatus('FINALIZED');
      http.expectOne(url('atualizar-orcamento')).flush(
        apiBudgetFixture({ status: 'FINALIZED' })
      );
      fixture.detectChanges();

      expect(component.isFinalized).toBeTrue();
      expect(component.nextStatuses).toEqual([]);
      expect(fixture.nativeElement.textContent).not.toContain('+ Novo serviço');
      expect(fixture.nativeElement.textContent).not.toContain('Editar dados');
    });

    it('edita a base de preços do rascunho e recalcula', async () => {
      await openWithComposition();

      component.openEditBudget();
      component.budgetEditForm.patchValue({ monetaryBaseDate: '2026-10-01' });
      component.updateBudget();

      const request = http.expectOne(url('atualizar-orcamento'));
      expect(request.request.body).toEqual({
        budget_id: 10,
        description: 'Conservação rotineira 2027',
        source_file_uf: 'GO',
        monetary_base_date: '2026-10-01',
        methodology: 'SC',
        type_system: 'ON'
      });
      request.flush({ ...WITH_COMPOSITION(), monetary_base_date: '2026-10-01' });

      expect(component.showEditBudgetForm).toBeFalse();
      const recalc = http.expectOne(url('calcular-orcamento'));
      expect(recalc.request.body.monetary_base_date).toBe('2026-10-01');
      recalc.flush(calculated('12', '1200'));
    });

    it('com o orçamento ativo, envia só a descrição', async () => {
      await setUp(apiBudgetFixture({ status: 'ACTIVE' }));

      component.openEditBudget();
      expect(component.budgetEditForm.controls.sourceFileUf.disabled).toBeTrue();
      component.budgetEditForm.patchValue({ description: 'Nova descrição' });
      component.updateBudget();

      const request = http.expectOne(url('atualizar-orcamento'));
      expect(request.request.body).toEqual({
        budget_id: 10,
        description: 'Nova descrição'
      });
      request.flush(apiBudgetFixture({ status: 'ACTIVE', description: 'Nova descrição' }));

      expect(component.budget!.description).toBe('Nova descrição');
    });

    it('exclui o orçamento rascunho e volta ao projeto', async () => {
      await setUp();
      spyOn(window, 'confirm').and.returnValue(true);
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

      component.deleteBudget();

      const request = http.expectOne(req => req.url === url('excluir-orcamento'));
      expect(request.request.params.get('budget_id')).toBe('10');
      request.flush(null);

      expect(navigate).toHaveBeenCalledWith(['/projetos', '1']);
    });

  });

  describe('NER do orçamento (UC4)', () => {

    const NER = { calculation_id: 7, ner: 4, location_name: 'Trecho BR-060' };

    it('mostra o NER vinculado', async () => {
      await setUp(apiBudgetFixture({ ner: NER }));

      expect(component.budget!.ner).toEqual({
        calculationId: 7,
        ner: 4,
        locationName: 'Trecho BR-060'
      });
      const text = fixture.nativeElement.textContent;
      expect(fixture.nativeElement.querySelector('[data-testid="ner-value"]').textContent).toContain('4');
      expect(text).toContain('Trecho BR-060');
      expect(text).toContain('Recalcular NER');
    });

    it('oferece o cálculo do NER com volta ao orçamento', async () => {
      await setUp();

      const link: HTMLAnchorElement = Array.from(
        fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>
      ).find(item => item.textContent?.includes('Calcular NER'))!;

      expect(fixture.nativeElement.textContent).toContain('Nenhum NER vinculado');
      expect(link.getAttribute('href')).toBe('/ner?orcamento=10');
    });

    it('desvincula o NER', async () => {
      await setUp(apiBudgetFixture({ ner: NER }));
      spyOn(window, 'confirm').and.returnValue(true);

      component.unlinkNer();

      const request = http.expectOne(req => req.url === url('desvincular-ner-orcamento'));
      expect(request.request.method).toBe('DELETE');
      expect(request.request.params.get('budget_id')).toBe('10');
      request.flush(null);
      fixture.detectChanges();

      expect(component.budget!.ner).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Nenhum NER vinculado');
    });

  });

  it('esconde as ações de BDI em orçamento finalizado', async () => {
    await setUp(apiBudgetFixture({ status: 'FINALIZED', bdis: [LINK] }));

    expect(component.isFinalized).toBeTrue();
    expect(fixture.nativeElement.textContent).not.toContain('Vincular BDI');
    expect(fixture.nativeElement.textContent).not.toContain('Desvincular');
  });
});


describe('latestIsoDate', () => {
  it('devolve a data mais recente e ignora valores inválidos', () => {
    expect(latestIsoDate(['2023-07-01', '2025-01-01', 'xx', '2024-07-01'])).toBe('2025-01-01');
  });

  it('devolve null sem datas', () => {
    expect(latestIsoDate([])).toBeNull();
    expect(latestIsoDate(undefined)).toBeNull();
  });
});
