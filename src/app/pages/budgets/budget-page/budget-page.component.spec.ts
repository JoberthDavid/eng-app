import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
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
    fixture.detectChanges();
  }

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
