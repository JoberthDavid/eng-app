import { By } from '@angular/platform-browser';
import { SiteMapComponent } from '../../../components/site-map/site-map.component';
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
  ApiBudgetAnpMaterials,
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
const LINKS_URL = integrationUrl('budget-engine', 'consultar-materiais-anp-orcamento');
const SAVE_LINKS_URL = integrationUrl('budget-engine', 'gravar-materiais-anp-orcamento');
const LINKS: ApiBudgetAnpMaterials = {
  budget_id: 1,
  budget_status: 'DRAFT',
  materials: [
    {
      sicro_code: 'M0104', sicro_description: 'Cimento asfáltico CAP 50/70', sicro_unit: 't',
      anp_product_id: 1, anp_product_name: 'CAP 50/70', suggested_product_id: 1, suggested_product_name: 'CAP 50/70',
    },
    {
      sicro_code: 'M1946', sicro_description: 'Emulsão asfáltica RR-1C', sicro_unit: 't',
      anp_product_id: null, anp_product_name: null, suggested_product_id: 2, suggested_product_name: 'EMULSÃO RR-1C',
    },
  ],
  anp_products: [
    { id: 1, name: 'CAP 50/70', discontinued_after: null },
    { id: 2, name: 'EMULSÃO RR-1C', discontinued_after: null },
  ],
  messages: [],
};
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
    tax_rate: '27.250',
    acquisition_price: '5154.6392',
    price_with_taxes: '5927.8351',
    freight_lines: delivered ? [{ via: 'PV', km: '500.000', coefficient: '0.253', cost: '126.5000' }] : [],
    freight_base: delivered ? '153.4390' : null,
    freight_factor: delivered ? '1.500000' : null,
    toll: '0.0000',
    freight: delivered ? '230.1585' : null,
    freight_price: delivered ? '280.6811' : null,
    freight_with_taxes: delivered ? '322.7833' : null,
    eligible: true,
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
    index_cap_id: null,
    index_adp_id: null,
    index_emulsion_id: null,
    index_transport_id: null,
    pis_percent: '1.650',
    cofins_percent: '7.600',
    destination: '',
    destination_latitude: null,
    destination_longitude: null,
    route_factor: '1.30',
  },
  bdi: null,
  budget_bdis: [{ id: 4, name: 'BDI materiais' }],
  indexes: {
    acquisition: {
      CAP: { id: 21, name: 'Cimento Asfáltico de Petróleo (CAP)', label: 'Cimento Asfáltico de Petróleo (CAP) (01/2000 = 100)' },
      ADP: null,
      EMULSAO: null,
    },
    transport: { id: 3, name: 'Pavimentação', label: 'Pavimentação (01/2000 = 100)' },
    transport_factor: '1.500000',
  },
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
  products: [
    {
      id: 1,
      name: 'CAP 50/70',
      unit: 't',
      sicro_codes: ['M0104'],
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
      id: 2,
      name: 'EMULSÃO RR-1C',
      unit: 't',
      sicro_codes: ['M1946'],
      adopted_origin_id: null,
      adopted_price: null,
      origins: [
        price(
          1,
          null,
          false,
          'A ANP não tem preço do produto em MG até 07/2023.',
        ),
      ],
    },
  ],
  materials: [
    {
      code: 'M0104',
      description: 'Cimento asfáltico CAP 50/70',
      unit: 't',
      anp_product_id: 1,
      anp_product_name: 'CAP 50/70',
      adopted_origin_id: 1,
    },
    {
      code: 'M1946',
      description: 'Emulsão asfáltica RR-1C',
      unit: 't',
      anp_product_id: 2,
      anp_product_name: 'EMULSÃO RR-1C',
      adopted_origin_id: null,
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
  const flushBudget = (body: object = BUDGET) => {
    if (!http) return;
    http.match((r) => r.url === BUDGET_URL).forEach((request) => request.flush(body));
  };

  /** Vínculo SICRO → ANP (pedido ao abrir a tela). */
  const flushLinks = (body: ApiBudgetAnpMaterials = LINKS) =>
    http.match((r) => r.url === LINKS_URL).forEach((request) => request.flush(body));

  const flushGet = (body: ApiBudgetAsphaltMaterials = DATA) => {
    flushBudget();
    flushLinks();
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  afterEach(() => {
    if (http) {
      flushBudget();
      flushLinks();
    }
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
    const adopted = element('[data-testid="row-1-1"]');
    expect(adopted.classList).toContain('row-adopted');
    expect(adopted.textContent).toContain('5.960,37');
    expect(adopted.textContent).toContain('Adotado');
    expect(element('[data-testid="row-1-2"]').textContent).toContain(
      'Sem distância',
    );
    expect(element('[data-testid="row-1-2"]').textContent).toContain(
      'região CO',
    );
    expect(text()).toContain('A ANP não tem preço');
    expect(adopted.textContent).toContain('CAP 50/70');
    expect(adopted.textContent).toContain('M0104');
    expect(text()).toContain('Escolha o BDI');
    expect(component.materialCount()).toBe(2);
    expect(component.adoptedCount()).toBe(1);

    component.onlyAdopted.set(true);
    expect(component.rows().length).toBe(1);
    component.onlyAdopted.set(false);
    component.updateSearch('canedo');
    expect(component.rows().map((row) => row.origin.id)).toEqual([2]);
  });

  it('grava o BDI, as séries e PIS/COFINS escolhidos', () => {
    setup({ budgetId: '1' });
    flushGet();
    expect(text()).toContain('Em uso: Cimento Asfáltico de Petróleo (CAP) (01/2000 = 100)');
    expect(text()).toContain('Padrão (Pavimentação)');
    expect(component.config.pis_percent).toBe('1,65');
    expect(component.configDirty).toBeFalse();
    component.config.budget_bdi_id = '4';
    component.config.index_emulsion_id = '7';
    component.config.cofins_percent = '60';
    expect(component.configInvalid).toBe('PIS e COFINS entre 0 e 50 %.');
    component.config.cofins_percent = '7,6';
    fixture.detectChanges();
    expect(component.configDirty).toBeTrue();
    component.saveConfig();

    const request = http.expectOne(CONFIG_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      budget_id: 1,
      budget_bdi_id: 4,
      index_cap_id: null,
      index_adp_id: null,
      index_emulsion_id: 7,
      index_transport_id: null,
      pis_percent: '1.650',
      cofins_percent: '7.600',
      destination: '',
      destination_uf: '',
      icms_regime: 'OBRA',
      destination_latitude: null,
      destination_longitude: null,
      route_factor: '1.30',
    });
    request.flush({
      ...DATA,
      config: { ...DATA.config, budget_bdi_id: 4, index_emulsion_id: 7 },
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
        { origin_id: 2, km_ln: '0', km_rp: '0', km_pv: '30.5', km_fo: '0', toll: '0' },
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

  it('cria "Transporte de" o material escolhido no serviço com o BDI', () => {
    setup({ budgetId: '1' });
    flushGet();
    const row = element('[data-testid="composition-M0104"]');
    // Origem adotada (REGAP, 500 km PV) e o transporte por t (com ICMS, sem BDI).
    expect(row.textContent).toContain('REGAP');
    expect(row.textContent).toContain('500 km PV');
    expect(row.textContent).toContain('280,68');
    // Sem transporte calculado: só a aquisição.
    expect(element('[data-testid="compose-transport-M1946"]')).toBeNull();
    expect(element('[data-testid="compose-acquisition-M1946"]')).not.toBeNull();

    (element('[data-testid="compose-transport-M0104"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element('[data-testid="compose-form"]')).not.toBeNull();
    expect(element('[data-testid="compose-name"]').textContent).toContain(
      'Transporte de CAP 50/70',
    );

    component.submitCompose();
    expect(component.composeError).toBe('Escolha o serviço ou crie um novo.');
    component.composeForm.service = '11';
    component.submitCompose();
    expect(component.composeError).toBe('Escolha o BDI da composição.');
    component.composeForm.budget_bdi_id = '4';
    component.composeForm.factor = '0,05';
    component.submitCompose();

    const create = http.expectOne((r) => r.url === COMPOSE_URL);
    expect(create.request.body).toEqual({
      budget_id: 1, material_code: 'M0104', kind: 'TRANSPORT', factor: '0.050000', budget_bdi_id: 4, service_id: 11,
    });
    create.flush({
      ...DATA,
      materials: [
        {
          ...DATA.materials[0],
          own_composition: {
            id: 1,
            acquisition: null,
            transport: { id: 21, code: 'PC-0001', description: 'Transporte de CAP', service_ids: [11] },
            combined: { id: 22, code: 'PC-0002', description: 'Fornecimento e transporte de CAP', service_ids: [] },
            origin_id: 1, origin_name: 'REGAP',
          },
        },
        DATA.materials[1],
      ],
      created: {
        material_code: 'M0104', kind: 'TRANSPORT', id: 21, code: 'PC-0001',
        description: 'Transporte de CAP 50/70', service_id: 11, budget_composition_id: 5,
        warnings: [],
      },
    });
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(text()).toContain('Composição PC-0001 (Transporte de CAP 50/70) gravada');
    expect(element('[data-testid="own-transport-M0104"]').textContent).toContain('PC-0001');
    expect(element('[data-testid="own-combined-M0104"]').textContent).toContain('PC-0002');
    expect(element('[data-testid="own-acquisition-M0104"]')).toBeNull();
    const cell = element('[data-testid="composition-M0104"]').textContent ?? '';
    expect(cell).toContain('transporte, REGAP');
    expect(cell).toContain('1 - Fornecimento de CAP');
    expect(cell).toContain('Atualizar transporte');
    expect(element('[data-testid="compose-form"]')).toBeNull();
  });

  it('cria "Aquisição de" escolhendo o material e o tipo no formulário', () => {
    setup({ budgetId: '1' });
    flushGet();
    (element('[data-testid="compose-open"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    component.submitCompose();
    expect(component.composeError).toBe('Escolha o material.');

    // Material sem frete: o transporte é recusado já na tela.
    component.composeForm.material_code = 'M1946';
    component.composeForm.kind = 'TRANSPORT';
    component.composeChanged();
    component.submitCompose();
    expect(component.composeError).toContain('M1946 não tem transporte calculado');

    component.composeForm.kind = 'ACQUISITION';
    component.composeChanged();
    expect(component.composeForm.description).toBe(`Aquisição de ${DATA.materials[1].anp_product_name}`);
    expect(component.composeForm.unit).toBe(DATA.materials[1].unit);
    component.composeForm = { ...component.composeForm, service: 'new', budget_bdi_id: '4', quantity: '3' };
    component.submitCompose();
    const create = http.expectOne((r) => r.url === COMPOSE_URL);
    expect(create.request.body).toEqual(jasmine.objectContaining({
      material_code: 'M1946', kind: 'ACQUISITION',
      new_service: { description: `Aquisição de ${DATA.materials[1].anp_product_name}`, unit: DATA.materials[1].unit, quantity: '3.000000' },
    }));
    create.flush({ detail: 'erro' }, { status: 400, statusText: 'Bad Request' });
  });

  it('serviço novo na soma dos planos vai sem quantidade', () => {
    setup({ budgetId: '1' });
    flushBudget({ ...BUDGET, quantity_source: 'WORK_PLANS' });
    flushGet();
    component.openCompose(DATA.materials[0], 'TRANSPORT');
    component.composeForm = { ...component.composeForm, service: 'new', budget_bdi_id: '4', quantity: '9' };
    component.submitCompose();
    const create = http.expectOne((r) => r.url === COMPOSE_URL);
    expect(create.request.body.new_service).toEqual({
      description: 'Transporte de CAP 50/70', unit: 't', quantity: '0',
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

  it('escolhe a UF da obra no grafo do ICMS e mostra a aresta por origem', () => {
    setup({ budgetId: '1' });
    flushGet({
      ...DATA,
      destination_uf: 'MG',
      ufs: ['GO', 'MG', 'SP'],
      products: DATA.products.map((product) => ({
        ...product,
        origins: product.origins.map((origin) => ({ ...origin, icms_route: 'SP → MG' })),
      })),
    });
    const select = fixture.nativeElement.querySelector('[data-testid="destination-uf"]') as HTMLSelectElement;
    expect(select.options.length).toBe(4);
    expect(select.options[0].textContent).toContain('UF do orçamento');
    expect(text()).toContain('SP → MG');

    component.config.destination_uf = 'GO';
    fixture.detectChanges();
    expect(component.configDirty).toBeTrue();
    component.saveConfig();
    const request = http.expectOne(CONFIG_URL);
    expect(request.request.body).toEqual(jasmine.objectContaining({ destination_uf: 'GO' }));
    request.flush({ ...DATA, destination_uf: 'GO', config: { ...DATA.config, destination_uf: 'GO' } });
    fixture.detectChanges();
    expect(component.configDirty).toBeFalse();
  });

  it('escolhe a hipótese de ICMS (obra, usina ou origem) e mostra o DIFAL', () => {
    setup({ budgetId: '1' });
    const regimes = [
      { code: 'OBRA', label: 'Obra — consumidor final (com DIFAL)', description: 'Interna da UF da obra.' },
      { code: 'USINA', label: 'Usina — contribuinte (insumo)', description: 'Interestadual.' },
      { code: 'ORIGEM', label: 'Interna da UF da origem (editais do DNIT)', description: 'Interna da origem.' },
    ];
    flushGet({
      ...DATA,
      icms_regimes: regimes,
      config: { ...DATA.config, icms_regime: 'OBRA' },
      products: DATA.products.map((product) => ({
        ...product,
        origins: product.origins.map((origin) => ({
          ...origin,
          icms_route: 'MG → DF + DIFAL',
          icms_interstate: '7',
          icms_difal: '13',
        })),
      })),
    });
    const select = fixture.nativeElement.querySelector('[data-testid="icms-regime"]') as HTMLSelectElement;
    expect(select.options.length).toBe(3);
    expect(text()).toContain('Interna da UF da obra.');
    expect(text()).toContain('MG → DF + DIFAL');
    expect(text()).toContain('7,00 + 13,00');

    select.value = select.options[1].value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.config.icms_regime).toBe('USINA');
    expect(text()).toContain('Interestadual.');
    component.saveConfig();
    const request = http.expectOne(CONFIG_URL);
    expect(request.request.body).toEqual(jasmine.objectContaining({ icms_regime: 'USINA' }));
    request.flush({ ...DATA, icms_regimes: regimes, config: { ...DATA.config, icms_regime: 'USINA' } });
    fixture.detectChanges();
    expect(component.configDirty).toBeFalse();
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

  it('mapa: refinarias e distribuidoras, canteiro pelo clique e as 3 origens mais próximas ligadas', () => {
    const origin = (id: number, kind: string, latitude: string, longitude: string) => ({
      ...DATA.origins[0], id, name: `Origem ${id}`, kind, latitude, longitude,
    });
    setup({ budgetId: '1' });
    flushGet({
      ...DATA,
      origins: [
        origin(1, 'refinaria', '-19.977100', '-44.095700'),
        origin(2, 'distribuidora', '-16.700000', '-49.100000'),
        origin(3, 'distribuidora', '-15.800000', '-47.900000'),
        origin(4, 'refinaria', '-23.000000', '-46.000000'),
        { ...DATA.origins[1], id: 5 },
      ],
    });
    expect(element('[data-testid="asphalt-site-map"]')).not.toBeNull();
    // Sem canteiro: todas as origens com coordenadas, nenhuma ligada.
    expect(component.mapPlaces.map((place) => [place.id, place.kind, place.line])).toEqual([
      [1, 'refinaria', false], [2, 'distribuidora', false], [3, 'distribuidora', false], [4, 'refinaria', false],
    ]);

    fixture.debugElement.query(By.directive(SiteMapComponent)).componentInstance
      .pointChange.emit({ latitude: -16.0, longitude: -48.0 });
    fixture.detectChanges();
    expect(component.config.latitude).toBe('-16,000000');
    expect(component.config.longitude).toBe('-48,000000');
    expect(component.mapPlaces.filter((place) => place.line).map((place) => place.id)).toEqual([1, 2, 3]);
    expect(component.configDirty).toBeTrue();

    component.saveConfig();
    const request = http.expectOne(CONFIG_URL);
    expect(request.request.body).toEqual(
      jasmine.objectContaining({ destination_latitude: '-16.000000', destination_longitude: '-48.000000' }),
    );
    request.flush({
      ...DATA,
      config: { ...DATA.config, destination_latitude: '-16.000000', destination_longitude: '-48.000000' },
      site_messages: ['NER recalculado no ponto do canteiro: 3 → 4.'],
    });
    fixture.detectChanges();
    expect(text()).toContain('Parâmetros gravados. NER recalculado no ponto do canteiro: 3 → 4.');
  });

  it('grava o pedágio da rota e mostra a equação do frete', fakeAsync(() => {
    setup({ budgetId: '1' });
    flushGet();
    expect(element('[data-testid="freight-equation"]').textContent).toContain('26,939 + 0,253');
    const input = element('[data-testid="toll-2"]') as HTMLInputElement;
    input.value = 'dez';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();
    expect(component.invalidDrafts).toBeTrue();
    input.value = '4,25';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();
    expect(component.invalidDrafts).toBeFalse();
    (element('[data-testid="save-routes"]') as HTMLButtonElement).click();
    const request = http.expectOne(ROUTES_URL);
    expect(request.request.body.routes[0]).toEqual(
      jasmine.objectContaining({ origin_id: 2, toll: '4.25' }),
    );
    request.flush(DATA);
  }));

  it('detalha o frete da portaria na linha', () => {
    setup({ budgetId: '1' });
    flushGet();
    const row = component.rows().find((item) => item.price.freight_lines.length)!;
    const testid = `row-${row.product.id}-${row.origin.id}`;
    (element(`[data-testid="${testid}"] .link-button`) as HTMLButtonElement).click();
    fixture.detectChanges();
    const detail = element('.freight-detail').textContent ?? '';
    expect(detail).toContain('0,253');
    expect(detail).toContain('153,44');
    expect(detail).toContain('Portaria DNIT 1977/2017');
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

  it('vincula os materiais do SICRO aos produtos da ANP e recalcula', () => {
    setup({ budgetId: '1' });
    flushGet();
    expect(element('[data-testid="anp-link-M0104"]').textContent).toContain('Cimento asfáltico CAP 50/70');
    expect(element('[data-testid="anp-link-M1946"]').textContent).toContain('EMULSÃO RR-1C');
    expect(component.linkDraft).toEqual({ M0104: '1', M1946: '' });
    expect(component.linksDirty).toBeFalse();
    expect(element('[data-testid="substitution-M0104"]').textContent).toContain('ANP: CAP 50/70');

    // A sugestão do pricebook só preenche; quem grava é o usuário.
    const fill = element('[data-testid="anp-fill-suggested"]') as HTMLButtonElement;
    expect(fill.textContent).toContain('(1)');
    fill.click();
    fixture.detectChanges();
    expect(component.linkDraft['M1946']).toBe('2');
    expect(component.linksDirty).toBeTrue();
    component.linkDraft['M0104'] = '';

    (element('[data-testid="anp-save-links"]') as HTMLButtonElement).click();
    const save = http.expectOne((r) => r.url === SAVE_LINKS_URL);
    expect(save.request.method).toBe('PUT');
    expect(save.request.body).toEqual({
      budget_id: 1,
      materials: [
        { sicro_code: 'M0104', anp_product_id: null },
        { sicro_code: 'M1946', anp_product_id: 2 },
      ],
    });
    save.flush({
      ...LINKS,
      materials: [
        { ...LINKS.materials[0], anp_product_id: null, anp_product_name: null },
        { ...LINKS.materials[1], anp_product_id: 2, anp_product_name: 'EMULSÃO RR-1C' },
      ],
    });
    flushGet({ ...DATA, products: [DATA.products[1]], materials: [DATA.materials[1]] });
    expect(text()).toContain('Vínculos gravados');
    expect(component.linksDirty).toBeFalse();
    expect(component.rows().map((row) => row.product.id)).toEqual([2]);
  });

  it('sem permissão de gravar, o vínculo só aparece', () => {
    setup({ budgetId: '1' });
    TestBed.inject(AuthService).user.set({
      id: '3', email: 'rev@example.com', is_active: true, is_superuser: false,
      permissions: ['budget-engine/consultar-materiais-asfalticos'],
    } as never);
    flushGet();
    expect(element('[data-testid="anp-save-links"]')).toBeNull();
    expect(element('[data-testid="anp-link-M0104"]').textContent).toContain('CAP 50/70');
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
