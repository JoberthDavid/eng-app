import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
} from '@angular/core/testing';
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

import {
  BituminousMaterialsPageComponent,
  monthLabel,
} from './bituminous-materials-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  ApiAsphaltOriginPrice,
  ApiBudgetAsphaltMaterials,
} from '../../../core/integrations/budget/budget-api.models';
import { AuthService } from '../../../core/auth/auth.service';

const GET_URL = integrationUrl(
  'budget-engine',
  'consultar-materiais-asfalticos',
);
const CONFIG_URL = integrationUrl(
  'budget-engine',
  'atualizar-materiais-asfalticos',
);
const ROUTES_URL = integrationUrl(
  'budget-engine',
  'gravar-rotas-materiais-asfalticos',
);
const INDEXES_URL = integrationUrl(
  'pricebook-engine',
  'listar-indices-reajustamento',
);

function price(
  originId: number,
  delivered: string | null,
  adopted = false,
  error: string | null = null,
): ApiAsphaltOriginPrice {
  return {
    origin_id: originId,
    icms: '18',
    anp_month: '2023-05-01',
    anp_locality: originId === 1 ? 'MG' : 'região CO',
    anp_price: '3000.0000',
    adjustment_factor: '1.250000',
    adjusted_price: '3750.0000',
    price_with_taxes: '5259.1463',
    freight_lines: delivered
      ? [
          {
            via: 'PV',
            km: '500.000',
            transport_code: '5914374',
            transport_description: 'Transporte PV',
            unit_cost: '1.0000',
            cost: '500.0000',
          },
        ]
      : [],
    freight: delivered ? '500.0000' : '0.0000',
    freight_with_taxes: delivered ? '701.2195' : '0.0000',
    delivered_price: delivered,
    adopted,
    error,
  };
}

const DATA: ApiBudgetAsphaltMaterials = {
  budget_id: 1,
  budget_status: 'DRAFT',
  uf: 'DF',
  monetary_base_date: '2023-07-01',
  target_month: '2023-07-01',
  config: { budget_bdi_id: null, adjustment_index_id: null, destination: '' },
  bdi: null,
  budget_bdis: [{ id: 4, name: 'BDI materiais' }],
  adjustment_index: { id: 6, name: 'IGP-DI', label: 'IGP-DI (08/1994 = 100)' },
  origins: [
    {
      id: 1,
      name: 'REGAP',
      municipality: 'Betim',
      uf: 'MG',
      material_codes: [],
      km_ln: '0.000',
      km_rp: '0.000',
      km_pv: '500.000',
      km_fo: '0.000',
      total_km: '500.000',
    },
    {
      id: 2,
      name: 'Distribuidora',
      municipality: 'Senador Canedo',
      uf: 'GO',
      material_codes: ['M0104'],
      km_ln: '0.000',
      km_rp: '0.000',
      km_pv: '0.000',
      km_fo: '0.000',
      total_km: '0.000',
    },
  ],
  materials: [
    {
      code: 'M0104',
      description: 'Cimento asfáltico CAP 50/70',
      unit: 't',
      adopted_origin_id: 1,
      adopted_price: '5960.3658',
      origins: [
        price(1, '5960.3658', true),
        price(
          2,
          null,
          false,
          'Sem distância: o preço posto na obra está sem frete.',
        ),
      ],
    },
    {
      code: 'M1946',
      description: 'Emulsão asfáltica RR-1C',
      unit: 't',
      adopted_origin_id: null,
      adopted_price: null,
      origins: [
        price(
          1,
          null,
          false,
          'A ANP não tem preço do material em MG até 07/2023.',
        ),
      ],
    },
  ],
  messages: [
    'Escolha o BDI dos materiais asfálticos (tabela de BDI do orçamento).',
  ],
};

describe('BituminousMaterialsPageComponent', () => {
  let fixture: ComponentFixture<BituminousMaterialsPageComponent>;
  let component: BituminousMaterialsPageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  function setup(
    params: Record<string, string>,
    query: Record<string, string> = {},
  ): void {
    TestBed.configureTestingModule({
      imports: [BituminousMaterialsPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap(params),
              queryParamMap: convertToParamMap(query),
            },
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BituminousMaterialsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === INDEXES_URL)
      .flush({
        results: [
          {
            id: 6,
            name: 'IGP-DI',
            base_date: '1994-08-01',
            discontinued_after: null,
          },
          {
            id: 7,
            name: 'INCC',
            base_date: '1994-08-01',
            discontinued_after: null,
          },
        ],
      });
  }

  const flushGet = (body: ApiBudgetAsphaltMaterials = DATA) => {
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  afterEach(() => http.verify());

  it('sem orçamento, orienta a abrir pelo orçamento', () => {
    setup({});
    fixture.detectChanges();
    http.expectNone((r) => r.url === GET_URL);
    expect(text()).toContain('Abra um orçamento');
  });

  it('aceita ?orcamento= e formata o mês', () => {
    setup({}, { orcamento: '1' });
    flushGet();
    expect(component.budgetId).toBe(1);
    expect(monthLabel('2023-05-01')).toBe('05/2023');
    expect(monthLabel(null)).toBe('—');
  });

  it('mostra preço por origem, adotada, pendências e avisos', () => {
    setup({ budgetId: '1' });
    flushGet();
    const adopted = element('[data-testid="row-M0104-1"]');
    expect(adopted.classList).toContain('row-adopted');
    expect(adopted.textContent).toContain('5.960,37');
    expect(adopted.textContent).toContain('Adotado');
    expect(element('[data-testid="row-M0104-2"]').textContent).toContain(
      'Sem distância',
    );
    expect(element('[data-testid="row-M0104-2"]').textContent).toContain(
      'região CO',
    );
    expect(text()).toContain('A ANP não tem preço');
    expect(text()).toContain('Escolha o BDI');
    expect(component.materialCount()).toBe(2);
    expect(component.adoptedCount()).toBe(1);

    component.onlyAdopted.set(true);
    expect(component.rows().length).toBe(1);
    component.onlyAdopted.set(false);
    component.updateSearch('canedo');
    expect(component.rows().map((row) => row.origin.id)).toEqual([2]);
  });

  it('grava o BDI e a série escolhidos', () => {
    setup({ budgetId: '1' });
    flushGet();
    component.config.budget_bdi_id = '4';
    component.config.adjustment_index_id = '7';
    fixture.detectChanges();
    expect(component.configDirty).toBeTrue();
    component.saveConfig();

    const request = http.expectOne(CONFIG_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      budget_id: 1,
      budget_bdi_id: 4,
      adjustment_index_id: 7,
      destination: '',
    });
    request.flush({
      ...DATA,
      config: { budget_bdi_id: 4, adjustment_index_id: 7, destination: '' },
      bdi: {
        budget_bdi_id: 4,
        name: 'BDI materiais',
        factor: '1.150000',
        percent: '15.0000',
      },
      messages: [],
    });
    fixture.detectChanges();
    expect(component.configDirty).toBeFalse();
    expect(text()).toContain('BDI, reajuste e destino gravados.');
    expect(text()).toContain('15,00 %');
  });

  it('grava só as distâncias alteradas, com km em ponto decimal', fakeAsync(() => {
    setup({ budgetId: '1' });
    flushGet();
    const input = element('[data-testid="km-PV-2"]') as HTMLInputElement;
    input.value = '30,5';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();

    (element('[data-testid="save-routes"]') as HTMLButtonElement).click();
    const request = http.expectOne(ROUTES_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      budget_id: 1,
      routes: [
        { origin_id: 2, km_ln: '0', km_rp: '0', km_pv: '30.5', km_fo: '0' },
      ],
    });
    request.flush(DATA);
    fixture.detectChanges();
    expect(component.dirty.size).toBe(0);
    expect(text()).toContain('Distâncias de 1 origem(ns) gravadas.');
  }));

  it('não grava distância inválida', fakeAsync(() => {
    setup({ budgetId: '1' });
    flushGet();
    const input = element('[data-testid="km-PV-2"]') as HTMLInputElement;
    input.value = 'trinta';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();
    expect(
      (element('[data-testid="save-routes"]') as HTMLButtonElement).disabled,
    ).toBeTrue();
    expect(input.classList).toContain('invalid');
  }));

  it('orçamento finalizado fica só para consulta', () => {
    setup({ budgetId: '1' });
    flushGet({ ...DATA, budget_status: 'FINALIZED' });
    expect(text()).toContain('somente para consulta');
    expect(element('[data-testid="save-routes"]')).toBeNull();
    expect(element('[data-testid="save-config"]')).toBeNull();
  });

  it('o Revisor só consulta, mesmo com o orçamento aberto', () => {
    setup({ budgetId: '1' });
    TestBed.inject(AuthService).user.set({
      id: '3',
      email: 'rev@example.com',
      is_active: true,
      is_superuser: false,
      permissions: ['budget-engine/consultar-materiais-asfalticos'],
    } as never);
    flushGet(DATA);
    expect(text()).toContain('Seu perfil só consulta');
    expect(element('[data-testid="save-routes"]')).toBeNull();
  });
});
