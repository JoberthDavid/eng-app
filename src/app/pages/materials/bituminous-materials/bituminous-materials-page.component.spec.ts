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
  coordinatePair,
  decimalInput,
  monthLabel,
} from './bituminous-materials-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import {
  ApiAsphaltOriginPrice,
  ApiBudgetAsphaltMaterials,
} from '../../../core/integrations/budget/budget-api.models';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';
import { of } from 'rxjs';
import { ChangeDetectorRef } from '@angular/core';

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
const BUDGET_URL = integrationUrl('budget-engine', 'consultar-orcamento');
const COMPOSE_URL = integrationUrl('budget-engine', 'criar-composicoes-materiais-asfalticos');
const BUDGET = {
  id: 1,
  quantity_source: 'MANUAL',
  services: [
    { id: 11, label: 1, code: 'S1', description: 'Fornecimento de CAP', unit: 't', quantity: '100', compositions: [] },
  ],
};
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
  config: {
    budget_bdi_id: null,
    adjustment_index_id: null,
    destination: '',
    destination_latitude: null,
    destination_longitude: null,
    route_factor: '1.30',
  },
  bdi: null,
  budget_bdis: [{ id: 4, name: 'BDI materiais' }],
  adjustment_index: { id: 6, name: 'IGP-DI', label: 'IGP-DI (08/1994 = 100)' },
  origins: [
    {
      id: 1,
      name: 'REGAP',
      kind: '',
      latitude: null,
      longitude: null,
      straight_km: null,
      suggested_km: null,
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
      kind: '',
      latitude: null,
      longitude: null,
      straight_km: null,
      suggested_km: null,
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

  /** Serviços do orçamento (pedidos ao abrir a tela e depois de gravar). */
  const flushBudget = (body: object = BUDGET) =>
    http.match((r) => r.url === BUDGET_URL).forEach((request) => request.flush(body));

  const flushGet = (body: ApiBudgetAsphaltMaterials = DATA) => {
    flushBudget();
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  afterEach(() => {
    flushBudget();
    http?.verify();
  });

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
      destination_latitude: null,
      destination_longitude: null,
      route_factor: '1.30',
      transport_ln: '',
      transport_rp: '',
      transport_pv: '',
      transport_fo: '',
    });
    request.flush({
      ...DATA,
      config: { ...DATA.config, budget_bdi_id: 4, adjustment_index_id: 7 },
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
    expect(text()).toContain('Parâmetros gravados.');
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

  it('substitui o material do SICRO pelo preço calculado e volta ao SICRO', () => {
    setup({ budgetId: '1' });
    const [cap, emulsion] = DATA.materials;
    const withPrices: ApiBudgetAsphaltMaterials = {
      ...DATA,
      materials: [
        { ...cap, composition_price: '3855.4217', composition_origin: 'Distribuidora', substitution: null },
        {
          ...emulsion,
          composition_price: '3012.0482',
          composition_origin: 'Distribuidora',
          substitution: { id: 9, code: 'CT-MA-002', description: 'Emulsão (ANP + ICMS)', source: 'ASPHALT' },
        },
      ],
    };
    flushGet(withPrices);
    expect(element('[data-testid="substitution-M0104"]').textContent).toContain('3.855,42');
    expect(element('[data-testid="substitution-M1946"]').textContent).toContain('Substituído por CT-MA-002');

    (element('[data-testid="substitute-M0104"]') as HTMLButtonElement).click();
    const create = http.expectOne(integrationUrl('budget-engine', 'criar-substituicao-insumo'));
    expect(create.request.body).toEqual({
      budget_id: 1,
      group: 'MA',
      source: 'ASPHALT',
      sicro_code: 'M0104',
      description: '',
    });
    create.flush({ id: 10 });
    flushGet({
      ...withPrices,
      materials: [
        {
          ...withPrices.materials[0],
          substitution: { id: 10, code: 'CT-MA-001', description: 'CAP (ANP + ICMS)', source: 'ASPHALT' },
        },
        withPrices.materials[1],
      ],
    });
    expect(text()).toContain('M0104 passa a valer o preço calculado');
    expect(element('[data-testid="substitution-M0104"]').textContent).toContain('CT-MA-001');

    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    (element('[data-testid="back-M1946"]') as HTMLButtonElement).click();
    const remove = http.expectOne((r) => r.url === integrationUrl('budget-engine', 'excluir-substituicao-insumo'));
    expect(remove.request.params.get('substitution_id')).toBe('9');
    remove.flush(null);
    flushGet(withPrices);
    expect(text()).toContain('M1946 voltou ao preço do SICRO');
  });

  it('cria a auxiliar de transporte e a principal no serviço com o BDI', () => {
    setup({ budgetId: '1' });
    flushGet();
    const row = element('[data-testid="composition-M0104"]');
    // Origem adotada (REGAP, 500 km PV) e o frete por t.
    expect(row.textContent).toContain('REGAP');
    expect(row.textContent).toContain('500 km PV (5914374)');
    expect(row.textContent).toContain('500,00');
    // Sem transporte calculado: sem botão.
    expect(element('[data-testid="compose-M1946"]')).toBeNull();

    (element('[data-testid="compose-M0104"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element('[data-testid="compose-form-M0104"]')).not.toBeNull();

    component.submitCompose(DATA.materials[0]);
    expect(component.composeError).toBe('Escolha o serviço ou crie um novo.');
    component.composeForm.service = '11';
    component.submitCompose(DATA.materials[0]);
    expect(component.composeError).toBe('Escolha o BDI da composição principal.');
    component.composeForm.budget_bdi_id = '4';
    component.composeForm.factor = '0,05';
    component.submitCompose(DATA.materials[0]);

    const create = http.expectOne((r) => r.url === COMPOSE_URL);
    expect(create.request.body).toEqual({
      budget_id: 1, material_code: 'M0104', factor: '0.050000', budget_bdi_id: 4, service_id: 11,
    });
    create.flush({
      ...DATA,
      materials: [
        {
          ...DATA.materials[0],
          own_composition: {
            id: 1, auxiliary_id: 21, auxiliary_code: 'PC-0001', auxiliary_description: 'Transporte de CAP',
            main_id: 22, main_code: 'PC-0002', main_description: 'Fornecimento e transporte de CAP',
            origin_id: 1, origin_name: 'REGAP', service_ids: [11],
          },
        },
        DATA.materials[1],
      ],
      created: {
        material_code: 'M0104', auxiliary_code: 'PC-0001', main_code: 'PC-0002', service_id: 11,
        budget_composition_id: 5, warnings: ['M0104 está com o preço do SICRO na composição.'],
      },
    });
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(text()).toContain('Composições PC-0001 (transporte) e PC-0002 (principal) gravadas');
    expect(text()).toContain('preço do SICRO na composição');
    expect(element('[data-testid="main-M0104"]').textContent).toContain('PC-0002');
    expect(element('[data-testid="composition-M0104"]').textContent).toContain('1 - Fornecimento de CAP');
    expect(element('[data-testid="compose-form-M0104"]')).toBeNull();
  });

  it('serviço novo na soma dos planos vai sem quantidade', () => {
    setup({ budgetId: '1' });
    flushBudget({ ...BUDGET, quantity_source: 'WORK_PLANS' });
    flushGet();
    component.openCompose(DATA.materials[0]);
    component.composeForm = { ...component.composeForm, service: 'new', budget_bdi_id: '4', quantity: '9' };
    component.submitCompose(DATA.materials[0]);
    const create = http.expectOne((r) => r.url === COMPOSE_URL);
    expect(create.request.body.new_service).toEqual({
      description: 'Fornecimento e transporte de Cimento asfáltico CAP 50/70', unit: 't', quantity: '0',
    });
    create.flush({ detail: 'M0104: nenhuma origem com transporte calculado.' }, { status: 409, statusText: 'Conflict' });
    expect(component.composeError).toContain('nenhuma origem com transporte calculado');
  });

  it('sem permissão de Cotações não substitui', () => {
    setup({ budgetId: '1' });
    TestBed.inject(AuthService).user.set({
      id: '3', email: 'rev@example.com', is_active: true, is_superuser: false,
      permissions: ['budget-engine/consultar-materiais-asfalticos'],
    } as never);
    flushGet({ ...DATA, materials: [{ ...DATA.materials[0], composition_price: '1.0000', substitution: null }] });
    expect(element('[data-testid="substitute-M0104"]')).toBeNull();
  });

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

  it('grava as coordenadas da obra coladas de um mapa e o fator', () => {
    setup({ budgetId: '1' });
    flushGet();
    component.config.latitude = '-19.919100, -43.938600';
    component.latitudeChanged(component.config.latitude);
    component.config.route_factor = '1,4';
    fixture.detectChanges();
    expect(component.config.longitude).toBe('-43,938600');
    expect(component.configInvalid).toBe('');
    component.saveConfig();
    const request = http.expectOne(CONFIG_URL);
    expect(request.request.body).toEqual(
      jasmine.objectContaining({
        destination_latitude: '-19.919100',
        destination_longitude: '-43.938600',
        route_factor: '1.40',
      }),
    );
    request.flush(DATA);
  });

  it('grava a composição de transporte dos asfálticos por via', () => {
    setup({ budgetId: '1' });
    flushGet();
    component.config.transport_pv = '12345';
    expect(component.configInvalid).toBe('Transporte (rodovia pavimentada): código do SICRO com 7 dígitos.');
    component.config.transport_pv = ' 5914647 ';
    expect(component.configInvalid).toBe('');
    expect(component.configDirty).toBeTrue();
    component.saveConfig();
    const request = http.expectOne(CONFIG_URL);
    expect(request.request.body).toEqual(jasmine.objectContaining({ transport_pv: '5914647', transport_ln: '' }));
    request.flush({
      ...DATA,
      config: { ...DATA.config, transport_pv: '5914647' },
      transports: [{ via: 'PV', code: '5914647', description: 'Caminhão tanque - pavimentada' }],
    });
    fixture.detectChanges();
    expect(component.configDirty).toBeFalse();
    expect(component.config.transport_pv).toBe('5914647');
    expect(text()).toContain('Caminhão tanque - pavimentada');
  });

  it('não grava coordenada inválida nem latitude sem longitude', fakeAsync(() => {
    setup({ budgetId: '1' });
    flushGet();
    const type = (testid: string, value: string) => {
      const input = element(`[data-testid="${testid}"]`) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      tick();
      fixture.detectChanges();
    };
    type('destination-latitude', '-19,9');
    expect(component.config.longitude).toBe('');
    expect(text()).toContain('Informe latitude e longitude juntas.');
    type('destination-longitude', '-200');
    expect(text()).toContain('Longitude inválida');
    expect(
      (element('[data-testid="save-config"]') as HTMLButtonElement).disabled,
    ).toBeTrue();
    component.saveConfig();
    http.expectNone(CONFIG_URL);
  }));

  it('mostra a sugestão de km e a põe na via pavimentada', () => {
    setup({ budgetId: '1' });
    const [regap, distributor] = DATA.origins;
    flushGet({
      ...DATA,
      config: {
        ...DATA.config,
        destination_latitude: '-15.793900',
        destination_longitude: '-47.882800',
      },
      origins: [
        { ...regap, kind: 'refinaria', straight_km: '600.0', suggested_km: '780.0' },
        { ...distributor, straight_km: '25.0', suggested_km: '32.5' },
      ],
    });
    expect(component.config.latitude).toBe('-15,7939');
    expect(element('[data-testid="suggestion-1"]').textContent).toContain('780,0');
    // REGAP já tem km; só a distribuidora está vazia.
    const fill = element('[data-testid="fill-suggestions"]') as HTMLButtonElement;
    expect(fill.textContent).toContain('(1)');
    fill.click();
    fixture.detectChanges();
    expect(component.draft(component.data()!.origins[1]).km_pv).toBe('32,5');
    expect(component.dirty.has(2)).toBeTrue();
    expect(element('[data-testid="fill-suggestions"]')).toBeNull();

    (element('[data-testid="use-suggestion-1"]') as HTMLButtonElement).click();
    expect(component.draft(component.data()!.origins[0]).km_pv).toBe('780');
    expect(component.dirty.has(1)).toBeTrue();
  });

  it('sem sugestões não mostra a coluna', () => {
    setup({ budgetId: '1' });
    flushGet();
    expect(text()).not.toContain('Sugestão (km)');
    expect(element('[data-testid="fill-suggestions"]')).toBeNull();
  });

  it('lê decimais e pares de coordenadas', () => {
    expect(decimalInput('-19,5', -90, 90, 6)).toBe('-19.500000');
    expect(decimalInput('', -90, 90, 6)).toBeNull();
    expect(decimalInput('91', -90, 90, 6)).toBeUndefined();
    expect(decimalInput('abc', -90, 90, 6)).toBeUndefined();
    expect(coordinatePair('-19.97710, -44.09570')).toEqual(['-19.97710', '-44.09570']);
    expect(coordinatePair('-19,9')).toBeNull();
    expect(coordinatePair('-19.9;-44.1')).toEqual(['-19.9', '-44.1']);
  });
});
