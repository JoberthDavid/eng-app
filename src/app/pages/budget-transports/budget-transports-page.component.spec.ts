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
  BudgetTransportsPageComponent,
  kmValue,
} from './budget-transports-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { SupplierLocation } from '../../models/occurrence.models';
import {
  ApiBudgetTransports,
  ApiTransportItem,
} from '../../core/integrations/budget/budget-api.models';

const GET_URL = integrationUrl(
  'budget-engine',
  'consultar-transportes-orcamento',
);
const LOCATIONS_URL = integrationUrl('budget-engine', 'listar-locais');
const ROUTES_URL = integrationUrl('budget-engine', 'gravar-rotas-transporte');
const MODE_URL = integrationUrl('budget-engine', 'atualizar-modo-transporte');
const GENERATE_URL = integrationUrl(
  'budget-engine',
  'gerar-servicos-transporte',
);

function sand(
  mass: string,
  momentum: string,
  route: ApiTransportItem['route'],
): ApiTransportItem {
  return {
    item_code: 'M0082',
    item_description: 'Areia média lavada',
    item_unit: 'm³',
    item_group: 'MA',
    mass_per_unit: '1.500000',
    mass,
    route,
    momentum,
    dmt: Number(mass) ? (Number(momentum) / Number(mass)).toFixed(3) : null,
    transports: [
      {
        via: 'LN',
        transport_code: '5914359',
        transport_description: 'Basculante LN',
        transport_unit: 'tkm',
        factor: '1.500000',
        mass,
        km: route ? route.km_ln : '0',
        momentum: '0',
      },
      {
        via: 'PV',
        transport_code: '5914389',
        transport_description: 'Basculante PV',
        transport_unit: 'tkm',
        factor: '1.500000',
        mass,
        km: route ? route.km_pv : '0',
        momentum,
      },
    ],
  };
}

const REPORT: ApiBudgetTransports = {
  budget_id: 1,
  budget_status: 'DRAFT',
  mode: 'EMBEDDED',
  mass_unit: 't',
  distance_unit: 'km',
  complete: true,
  services: [
    {
      service_id: 7,
      label: 1,
      code: 'S1',
      description: 'Concreto',
      unit: 'm³',
      quantity: '100.000000',
      items: [
        sand('150.000000', '4500.000000', {
          origin: 'Areal',
          destination: 'Obra',
          km_ln: '0.000',
          km_rp: '0.000',
          km_pv: '30.000',
          km_fo: '0.000',
          total_km: '30.000',
        }),
      ],
    },
    {
      service_id: 8,
      label: 2,
      code: 'S2',
      description: 'Argamassa',
      unit: 'm³',
      quantity: '20.000000',
      items: [sand('30.000000', '0.000000', null)],
    },
  ],
  materials: [
    {
      item_code: 'M0082',
      item_description: 'Areia média lavada',
      item_unit: 'm³',
      item_group: 'MA',
      mass: '180.000000',
      momentum: '4500.000000',
      dmt: '25.000',
      services: 2,
      services_without_route: 1,
    },
  ],
  transports: [
    {
      transport_code: '5914389',
      transport_description: 'Basculante PV',
      transport_unit: 'tkm',
      via: 'PV',
      momentum: '4500.000000',
    },
  ],
  transport_compositions: [],
  issues: [
    {
      code: 'TRANSPORT_WITHOUT_ROUTE',
      severity: 'WARNING',
      entity: 'TransportItem',
      entity_id: 'M0082',
      message: 'M0082 (Areia média lavada) sem distância em 1 de 2 serviço(s).',
    },
  ],
};

describe('BudgetTransportsPageComponent', () => {
  let fixture: ComponentFixture<BudgetTransportsPageComponent>;
  let component: BudgetTransportsPageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = (selector: string): HTMLElement =>
    fixture.nativeElement.querySelector(selector);

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [BudgetTransportsPageComponent],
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
    fixture = TestBed.createComponent(BudgetTransportsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const flushGet = (body: ApiBudgetTransports = REPORT) => {
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  it('converte distâncias digitadas em pt-BR', () => {
    http.expectOne((r) => r.url === GET_URL).flush(REPORT);
    expect(kmValue('')).toBe('0');
    expect(kmValue('35,5')).toBe('35.5');
    expect(kmValue('35.5')).toBe('35.5');
    expect(kmValue('1.234,25')).toBe('1234.25');
    expect(kmValue('abc')).toBeNull();
    expect(kmValue('1,23456')).toBeNull();
  });

  it('mostra DMT por material, rotas por serviço e pendências', () => {
    flushGet();
    const materials =
      element('[data-testid="materials-table"]').textContent ?? '';
    expect(materials).toContain('Areia média lavada');
    expect(materials).toContain('180,000');
    expect(materials).toContain('25,000');
    expect(materials).toContain('1 sem rota');
    expect(text()).toContain('1 · S1');
    // Só LN e PV ficam abertos: o SICRO não prevê RP nem ferrovia para o item.
    expect(element('[data-testid="km-PV-7-M0082"]')).not.toBeNull();
    expect(element('[data-testid="km-RP-7-M0082"]')).toBeNull();
    expect(text()).toContain('sem distância em 1 de 2');
  });

  it('grava só as rotas alteradas, com km em ponto decimal', fakeAsync(() => {
    flushGet();
    const input = element('[data-testid="km-PV-8-M0082"]') as HTMLInputElement;
    input.value = '12,5';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();

    (element('[data-testid="save-routes"]') as HTMLButtonElement).click();

    const request = http.expectOne(ROUTES_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      budget_id: 1,
      routes: [
        {
          service_id: 8,
          item_code: 'M0082',
          origin: '',
          supplier_location_id: null,
          destination: '',
          km_ln: '0',
          km_rp: '0',
          km_pv: '12.5',
          km_fo: '0',
        },
      ],
    });
    request.flush(REPORT);
    fixture.detectChanges();
    expect(text()).toContain('1 rota(s) gravada(s)');
    expect(component.dirty.size).toBe(0);
  }));

  it('copia a rota para o mesmo item nos outros serviços', () => {
    flushGet();
    const [s1, s2] = REPORT.services;
    component.copyToAll(s1, s1.items[0]);
    expect(component.dirty.has('8|M0082')).toBeTrue();
    expect(component.draft(s2, s2.items[0])).toEqual(
      jasmine.objectContaining({ origin: 'Areal', km_pv: '30' }),
    );
  });

  it('não grava distância inválida', fakeAsync(() => {
    flushGet();
    const input = element('[data-testid="km-PV-8-M0082"]') as HTMLInputElement;
    input.value = 'doze';
    input.dispatchEvent(new Event('input'));
    tick();
    fixture.detectChanges();

    expect(
      (element('[data-testid="save-routes"]') as HTMLButtonElement).disabled,
    ).toBeTrue();
    expect(input.classList).toContain('invalid');
  }));

  it('muda para transporte nos serviços e importa as composições', () => {
    flushGet();
    (element('[data-testid="mode-services"]') as HTMLInputElement).click();

    const mode = http.expectOne(MODE_URL);
    expect(mode.request.method).toBe('PATCH');
    expect(mode.request.body).toEqual({ budget_id: 1, mode: 'SERVICES' });
    mode.flush({ ...REPORT, mode: 'SERVICES' });
    fixture.detectChanges();

    expect(element('[data-testid="generate-services"]')).toBeNull(); // virou parte do recalcular
    const recalculate = element('[data-testid="recalculate"]') as HTMLButtonElement;
    expect(recalculate.getAttribute('aria-label')).toBe('Recalcular fatores e importar transportes nos serviços');
    recalculate.click();
    const refreshed = http.expectOne((r) => r.url === GET_URL);
    expect(refreshed.request.params.get('refresh')).toBeTruthy();
    refreshed.flush({ ...REPORT, mode: 'SERVICES' });
    const generate = http.expectOne(GENERATE_URL);
    expect(generate.request.body).toEqual({ budget_id: 1 });
    generate.flush({
      ...REPORT,
      mode: 'SERVICES',
      transport_compositions: [
        {
          id: 31,
          service_id: 7,
          service_label: 1,
          service_code: 'S1',
          label: 2,
          composition_id: '5914389',
          transport_description: 'Basculante PV',
          reference_base_date: '2023-07-01',
          factor: '45.000000',
          momentum: '4500.000000',
          parent_id: 30,
          parent_label: 1,
          parent_composition_id: '4011209',
        },
      ],
    });
    fixture.detectChanges();

    const imported = element('[data-testid="generated-services"]').textContent;
    expect(imported).toContain('1.2 · 5914389');
    expect(imported).toContain('4.500,00 t·km');
    expect(imported).toContain('transporte da composição');
    expect(imported).toContain('1.1 · 4011209');
    expect(component.message).toContain('atualizadas nos serviços');
    expect(element('[data-testid="recalculate"]').getAttribute('aria-label')).toBe(
      'Recalcular fatores e atualizar transportes nos serviços',
    );
  });

  it('no modo embutido, recalcular só recalcula os fatores', () => {
    flushGet();
    const recalculate = element('[data-testid="recalculate"]') as HTMLButtonElement;
    expect(recalculate.getAttribute('aria-label')).toBe('Recalcular fatores');
    recalculate.click();
    http.expectOne((r) => r.url === GET_URL).flush(REPORT);
    http.expectNone(GENERATE_URL);
    expect(component.message).toBe('Fatores recalculados.');
  });

  it('orçamento finalizado fica só para consulta', fakeAsync(() => {
    flushGet({ ...REPORT, budget_status: 'FINALIZED' });
    tick();
    fixture.detectChanges();
    expect(text()).toContain('somente para consulta');
    expect(element('[data-testid="save-routes"]')).toBeNull();
    expect(
      (element('[data-testid="km-PV-7-M0082"]') as HTMLInputElement).disabled,
    ).toBeTrue();
  }));
});

describe('BudgetTransportsPageComponent: origem em local cadastrado (UC15)', () => {
  function location(
    id: number,
    name: string,
    codes: string[],
    active = true,
  ): SupplierLocation {
    return {
      id,
      supplier: 1,
      name,
      street: null,
      number: null,
      complement: null,
      neighborhood: null,
      municipality: 'Sobradinho',
      state: 'DF',
      postal_code: null,
      latitude: '-15.650000',
      longitude: '-47.790000',
      source: 'MANUAL',
      external_reference: null,
      active,
      materials: codes.map((code, index) => ({
        id: index + 1,
        code,
        description: code,
        unit: 'm³',
        active: true,
      })),
      natures: [],
      created_at: '',
      updated_at: '',
    };
  }

  function setup(permissions: string[]) {
    TestBed.configureTestingModule({
      imports: [BudgetTransportsPageComponent],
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
    TestBed.inject(AuthService).user.set({
      id: '1',
      email: 'orc@example.com',
      is_active: true,
      is_superuser: false,
      permissions,
    } as never);
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(BudgetTransportsPageComponent);
    fixture.detectChanges();
    return { fixture, http, component: fixture.componentInstance };
  }

  it('lista primeiro os locais que vendem o material e grava o local', fakeAsync(() => {
    const { fixture, http, component } = setup([
      'budget-engine/consultar-transportes-orcamento',
      'budget-engine/gravar-rotas-transporte',
      'budget-engine/listar-locais',
    ]);
    http.expectOne((r) => r.url === GET_URL).flush(REPORT);
    http.expectOne((r) => r.url === LOCATIONS_URL).flush([
      location(3, 'Pedreira Norte', ['M0028']),
      location(4, 'Areal do Rio', ['M0082']),
      location(5, 'Areal fechado', ['M0082'], false),
    ]);
    fixture.detectChanges();
    tick();

    const select = fixture.nativeElement.querySelector(
      '[data-testid="origin-location-8-M0082"]',
    ) as HTMLSelectElement;
    const groups = [...select.querySelectorAll('optgroup')].map((group) => [
      group.label,
      [...group.querySelectorAll('option')].map((option) => option.textContent?.trim()),
    ]);
    expect(groups).toEqual([
      ['Vendem este material', ['Areal do Rio — Sobradinho/DF']],
      ['Outros locais', ['Pedreira Norte — Sobradinho/DF']],
    ]);

    const [, s2] = REPORT.services;
    component.chooseLocation(s2, s2.items[0], 4);
    expect(component.draft(s2, s2.items[0]).origin).toBe('Areal do Rio — Sobradinho/DF');
    component.saveRoutes();

    const request = http.expectOne(ROUTES_URL);
    expect(request.request.body.routes[0]).toEqual(
      jasmine.objectContaining({
        service_id: 8,
        origin: 'Areal do Rio — Sobradinho/DF',
        supplier_location_id: 4,
      }),
    );
    request.flush(REPORT);

    // Voltar para "Origem digitada" limpa o nome que veio do local.
    component.chooseLocation(s2, s2.items[0], 4);
    component.chooseLocation(s2, s2.items[0], null);
    expect(component.draft(s2, s2.items[0])).toEqual(
      jasmine.objectContaining({ origin: '', supplier_location_id: null }),
    );
    http.verify();
  }));

  it('sem permissão de listar locais, a origem fica só digitada', () => {
    const { fixture, http } = setup([
      'budget-engine/consultar-transportes-orcamento',
    ]);
    http.expectOne((r) => r.url === GET_URL).flush(REPORT);
    fixture.detectChanges();
    http.expectNone((r) => r.url === LOCATIONS_URL);
    expect(
      fixture.nativeElement.querySelector('[data-testid="origin-location-8-M0082"]'),
    ).toBeNull();
    http.verify();
  });
});
