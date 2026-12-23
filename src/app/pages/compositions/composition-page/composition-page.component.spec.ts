import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';

import { CompositionPageComponent, treePathFromParam } from './composition-page.component';
import { ProjectService } from '../../../services/project.service';
import { CompositionService } from '../../../core/integrations/composition/composition.service';
import { CompositionCatalogService } from '../../../services/composition-catalog.service';
import { BudgetApiService } from '../../../core/integrations/budget/budget-api.service';
import { ApiCompositionTransport } from '../../../core/integrations/budget/budget-api.models';
import {
  CompositionCalculationDetailResponse,
  CompositionCalculationRequest,
} from '../../../core/integrations/composition/composition.models';
import { Budget } from '../../../models/budget.model';
import { AuthService } from '../../../core/auth/auth.service';

/** Cálculo com as composições auxiliares dadas (código → filhos). */
function calculation(
  code: string,
  children: Record<string, string[]>,
): CompositionCalculationDetailResponse {
  return {
    unit_cost: '10',
    detail: {
      equipment: [],
      labor: [],
      materials: [],
      composition_references: (children[code] ?? []).map((child) => ({
        group: 'AX',
        code: child,
        description: 'Auxiliar ' + child,
        unit: 'un',
        quantity: '1',
        child_unit_cost: '1',
        line_cost: '1',
      })),
    },
  } as unknown as CompositionCalculationDetailResponse;
}

const budget = {
  id: '1',
  description: 'Orçamento teste',
  sourceFileUf: 'DF',
  typeSystem: 'SICRO',
  methodology: 'ON',
  monetaryBaseDate: '2017-01-01',
  services: [
    {
      id: '5',
      code: 'S1',
      description: 'Serviço 1',
      compositions: [
        { code: '100', description: 'Principal 100', referenceDate: '2023-07-01', quantity: 1 },
        { code: '200', description: 'Principal 200', referenceDate: '2023-07-01', quantity: 1 },
      ],
    },
  ],
} as unknown as Budget;

describe('treePathFromParam', () => {
  it('separa o caminho de códigos', () => {
    expect(treePathFromParam(null)).toEqual([]);
    expect(treePathFromParam('')).toEqual([]);
    expect(treePathFromParam('300')).toEqual(['300']);
    expect(treePathFromParam('300.400')).toEqual(['300', '400']);
  });
});

describe('CompositionPageComponent', () => {
  let fixture: ComponentFixture<CompositionPageComponent>;
  let component: CompositionPageComponent;
  let params: BehaviorSubject<ParamMap>;
  let query: BehaviorSubject<ParamMap>;
  let calculateDetail: jasmine.Spy;
  const tree: Record<string, string[]> = { '100': ['300'], '300': ['400'] };

  beforeEach(async () => {
    params = new BehaviorSubject(convertToParamMap({ budgetId: '1', code: '100' }));
    query = new BehaviorSubject(convertToParamMap({ servico: '5' }));
    calculateDetail = jasmine
      .createSpy('calculateDetail')
      .and.callFake((request: CompositionCalculationRequest) =>
        of(calculation(request.composition_code, tree)),
      );

    await TestBed.configureTestingModule({
      imports: [CompositionPageComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: params, queryParamMap: query } },
        {
          provide: ProjectService,
          useValue: {
            getBudgetById: () => budget,
            loadBudget: () => of(budget),
            getCompositionByBudget: (_: string, code: string) =>
              budget.services[0].compositions.find((item) => item.code === code) ?? null,
          },
        },
        { provide: CompositionService, useValue: { calculateDetail } },
        { provide: CompositionCatalogService, useValue: { getCompositionByCode: () => of(null) } },
        {
          provide: BudgetApiService,
          useValue: {
            getCompositionTransport: () =>
              of({ lines: [] } as unknown as ApiCompositionTransport),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CompositionPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const element = () => fixture.nativeElement as HTMLElement;
  const calculatedCodes = () =>
    calculateDetail.calls.allArgs().map(([request]) => request.composition_code);

  it('mostra o título da página e a estrutura da composição', () => {
    expect(element().querySelector('h1')?.textContent).toContain('Composição 100');
    expect(element().querySelector('h1')?.textContent).toContain('Principal 100');
    expect(element().querySelector('.page-eyebrow')?.textContent).toContain('Serviço S1');
    expect(element().querySelector('[data-testid="tree-node-300"]')?.textContent).toContain(
      'Auxiliar 300',
    );
    expect(element().querySelector('[data-testid="selected-composition"]')).toBeNull();
  });

  it('troca de composição quando só o parâmetro muda (a tela é reaproveitada)', () => {
    params.next(convertToParamMap({ budgetId: '1', code: '200' }));
    fixture.detectChanges();

    expect(component.composition?.code).toBe('200');
    expect(element().querySelector('h1')?.textContent).toContain('Composição 200');
    expect(calculatedCodes()).toEqual(['100', '200']);
    // 200 não tem auxiliares: sem estrutura.
    expect(element().querySelector('[data-testid="composition-structure"]')).toBeNull();
  });

  it('abre a auxiliar do ?no=, inclusive num link direto para um neto', () => {
    query.next(convertToParamMap({ servico: '5', no: '300.400' }));
    fixture.detectChanges();

    expect(calculatedCodes()).toEqual(['100', '300', '400']);
    expect(component.childNode?.composition.code).toBe('400');
    expect(element().querySelector('[data-testid="selected-composition"]')).not.toBeNull();
    expect(
      element().querySelector('[data-testid="tree-node-300.400"]')?.getAttribute('aria-current'),
    ).toBe('true');

    query.next(convertToParamMap({ servico: '5' }));
    fixture.detectChanges();
    expect(element().querySelector('[data-testid="selected-composition"]')).toBeNull();
  });

  it('avisa quando o ?no= não faz parte da estrutura', () => {
    query.next(convertToParamMap({ servico: '5', no: '999' }));
    fixture.detectChanges();

    expect(element().querySelector('[data-testid="selected-composition"]')?.textContent).toContain(
      'não faz parte desta estrutura',
    );
  });

  it('distingue a mesma auxiliar repetida e mostra só o código no painel', () => {
    calculateDetail.and.callFake((request: CompositionCalculationRequest) =>
      of(calculation(request.composition_code, { ...tree, '200': ['300', '300'] })),
    );
    params.next(convertToParamMap({ budgetId: '1', code: '200' }));
    query.next(convertToParamMap({ servico: '5', no: '300~2' }));
    fixture.detectChanges();

    const node = (path: string) => element().querySelector(`[data-testid="tree-node-${path}"]`);
    expect(node('300~2')?.getAttribute('aria-current')).toBe('true');
    expect(node('300')?.getAttribute('aria-current')).toBeNull();
    expect(
      element().querySelector('[data-testid="selected-composition"] .panel-title strong')
        ?.textContent?.trim(),
    ).toBe('300');
  });

  it('escolher um nó muda só o ?no= da URL', () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);

    (element().querySelector('[data-testid="tree-node-300"]') as HTMLButtonElement).click();
    expect(navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { no: '300' },
      queryParamsHandling: 'merge',
    }));

    (element().querySelector('[data-testid="tree-node-raiz"]') as HTMLButtonElement).click();
    expect(navigate.calls.mostRecent().args[1]?.queryParams).toEqual({ no: null });
  });

  it('soma o transporte ao custo unitário no modo EMBEDDED', () => {
    const transport: ApiCompositionTransport = {
      mode: 'EMBEDDED',
      service: { id: 7, code: '001', description: 'Tapa buraco' },
      composition_id: '4915757',
      reference_base_date: '2017-01-01',
      lines: [
        {
          item_code: 'M0082', item_description: 'Areia', item_unit: 'm³', via: 'PV',
          factor: '1.5', km: '30.000', transport_code: '5914374', transport_description: 'Transporte PV',
          transport_unit: 'tkm', transport_unit_cost: '1.00', cost: '45.0000', has_route: true
        },
        {
          item_code: 'M0083', item_description: 'Brita', item_unit: 'm³', via: 'PV',
          factor: '0.5', km: '0', transport_code: '5914374', transport_description: 'Transporte PV',
          transport_unit: 'tkm', transport_unit_cost: null, cost: null, has_route: false
        }
      ],
      transport_unit_cost: '45.0000',
      issues: []
    };
    component.calculation = { unit_cost: '255.10' } as CompositionCalculationDetailResponse;
    component.transport = transport;

    expect(component.unitCostWithTransport).toBeCloseTo(300.1, 4);

    component.transport = { ...transport, mode: 'SERVICES' };
    expect(component.unitCostWithTransport).toBeNull();
  });
});

describe('CompositionPageComponent com FIT (UC9)', () => {
  let calculateDetail: jasmine.Spy;
  let getFit: jasmine.Spy;
  let getCalculationData: jasmine.Spy;

  let fixture: ComponentFixture<CompositionPageComponent>;

  function create(applies: boolean, canFit = true, data: unknown = null): void {
    const marked = {
      ...budget,
      services: [
        {
          ...budget.services[0],
          compositions: budget.services[0].compositions.map((item) => ({ ...item, fitApplies: applies })),
        },
      ],
    };
    calculateDetail = jasmine
      .createSpy('calculateDetail')
      .and.callFake((request: CompositionCalculationRequest) => of(calculation(request.composition_code, {})));
    getFit = jasmine.createSpy('getFit').and.returnValue(of({ result: { fit: '0.0193' } }));
    getCalculationData = jasmine
      .createSpy('getCalculationData')
      .and.returnValue(
        of(data ?? { budget_id: 1, budget_status: 'ACTIVE', finalization: null, input_values: [], compositions_by_base_date: {} }),
      );

    TestBed.configureTestingModule({
      imports: [CompositionPageComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: new BehaviorSubject(convertToParamMap({ budgetId: '1', code: '100' })),
            queryParamMap: new BehaviorSubject(convertToParamMap({ servico: '5' })),
          },
        },
        {
          provide: ProjectService,
          useValue: { getBudgetById: () => marked, loadBudget: () => of(marked), getCompositionByBudget: () => null },
        },
        { provide: CompositionService, useValue: { calculateDetail } },
        { provide: CompositionCatalogService, useValue: { getCompositionByCode: () => of(null) } },
        { provide: AuthService, useValue: { can: () => canFit } },
        {
          provide: BudgetApiService,
          useValue: {
            getFit,
            getCalculationData,
            getCompositionTransport: () => of({ lines: [] } as unknown as ApiCompositionTransport),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CompositionPageComponent);
    fixture.detectChanges();
  }

  const sentFit = () => calculateDetail.calls.mostRecent().args[0].fit_percentage;

  it('manda o FIT no cálculo quando a composição está marcada', () => {
    create(true);
    expect(getFit).toHaveBeenCalledWith(1);
    expect(sentFit()).toBe('0.0193');
  });

  it('calcula sem FIT (nem consulta) quando a composição não está marcada', () => {
    create(false);
    expect(getFit).not.toHaveBeenCalled();
    expect(sentFit()).toBeUndefined();
  });

  it('calcula sem FIT quando o perfil não consulta o FIT', () => {
    create(true, false);
    expect(getFit).not.toHaveBeenCalled();
    expect(getCalculationData).not.toHaveBeenCalled();
    expect(sentFit()).toBeUndefined();
  });

  it('manda os valores e as estruturas do orçamento (13) e avisa do finalizado', () => {
    const structure = { generic_item: '100', production: '2' };
    create(false, true, {
      budget_id: 1,
      budget_status: 'FINALIZED',
      finalization: { finalized_at: '2026-12-18T14:55:10Z' },
      input_values: [{ code: 'M0786', value: '156.8100', classification: null }],
      compositions_by_base_date: { '2023-07-01': [structure], '2024-01-01': [{ generic_item: 'X' }] },
    });
    expect(getCalculationData).toHaveBeenCalledWith('1');
    const request = calculateDetail.calls.mostRecent().args[0];
    expect(request.input_values).toEqual([{ code: 'M0786', value: '156.8100', classification: null }]);
    expect(request.compositions).toEqual([structure]);
    expect(fixture.nativeElement.querySelector('[data-testid="composition-finalized"]')?.textContent).toContain(
      'finalizado em 18/12/2026',
    );
  });

  it('no erro do cálculo, mostra o motivo do motor e os avisos do orçamento', () => {
    create(false, true, {
      budget_id: 1, budget_status: 'ACTIVE', finalization: null, input_values: [],
      compositions_by_base_date: {}, warnings: ['PM-0003: frete de M1943 sem preço (sem ICMS).'],
    });
    calculateDetail.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { detail: 'No monetary values found for input: PM-0003' } })),
    );
    fixture.componentInstance['calculateComposition']();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('No monetary values found for input: PM-0003');
    expect(text).toContain('PM-0003: frete de M1943 sem preço');
    expect(text).toContain('O insumo PM-0003 não tem preço no SICRO');
    expect(text).toContain('Valores de insumo');
  });

  it('diz quando os dados do orçamento não carregaram', () => {
    create(false);
    getCalculationData.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'Erro interno.' } })),
    );
    calculateDetail.and.returnValue(
      throwError(() => new HttpErrorResponse({ status: 404, error: { detail: 'Composition not found: PC-0002' } })),
    );
    fixture.componentInstance['loadBudgetDataThenCalculate']();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Composition not found: PC-0002');
    expect(text).toContain('Os dados do orçamento não carregaram: Erro interno.');
  });

  it('sem dados do orçamento, não manda input_values nem compositions', () => {
    create(false);
    const request = calculateDetail.calls.mostRecent().args[0];
    expect(request.input_values).toBeUndefined();
    expect(request.compositions).toBeUndefined();
  });
});
