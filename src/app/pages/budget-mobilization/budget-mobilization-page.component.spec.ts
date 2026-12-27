import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { BudgetMobilizationPageComponent, decimalValue } from './budget-mobilization-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import {
  ApiBudgetMobilization,
  ApiMobilizationEquipment,
} from '../../core/integrations/budget/budget-api.models';

const GET_URL = integrationUrl('budget-engine', 'consultar-mobilizacao-orcamento');
const SAVE_URL = integrationUrl('budget-engine', 'gravar-mobilizacao-orcamento');
const LOCATIONS_URL = integrationUrl('budget-engine', 'listar-locais');

const TRANSPORTER = {
  code: 'E9665',
  description: 'Cavalo mecânico com semi-reboque e capacidade de 35 t - 210 kW',
  productive_price: '374.0850',
};

function equipment(overrides: Partial<ApiMobilizationEquipment>): ApiMobilizationEquipment {
  return {
    code: 'E9524',
    description: 'Motoniveladora - 93 kW',
    productive_price: '300.0000',
    unproductive_price: '100.0000',
    composition_codes: ['C1'],
    quantity: 1,
    mode: 'TRANSPORTED',
    default: true,
    transporter: TRANSPORTER,
    transporter_hours: '5.0000',
    equipment_hours: '3.0000',
    trip_cost: '2170.43',
    mobilization_cost: '2170.43',
    demobilization_cost: '2170.43',
    total_cost: '4340.86',
    ...overrides,
  };
}

const REPORT: ApiBudgetMobilization = {
  budget_id: 1,
  budget_status: 'DRAFT',
  monetary_base_date: '2023-07-01',
  complete: true,
  route: {
    origin: 'Base',
    supplier_location_id: null,
    destination: 'Obra',
    km_ln: '0.000',
    km_rp: '0.000',
    km_pv: '80.000',
    total_km: '80.000',
    speed_ln: '15.00',
    speed_rp: '25.00',
    speed_pv: '40.00',
    loading_hours: '1.0000',
    one_way_hours: '2.0000',
  },
  default_transporter_code: 'E9665',
  transporters: [
    TRANSPORTER,
    { code: 'E9666', description: 'Cavalo mecânico 45 t', productive_price: '404.1817' },
  ],
  equipments: [
    equipment({}),
    equipment({
      code: 'E9571',
      description: 'Caminhão basculante 10 m³',
      mode: 'SELF_PROPELLED',
      transporter: null,
      transporter_hours: '0',
      equipment_hours: '2.0000',
      trip_cost: '400.00',
      mobilization_cost: '400.00',
      demobilization_cost: '400.00',
      total_cost: '800.00',
    }),
  ],
  mobilization_cost: '2570.43',
  demobilization_cost: '2570.43',
  total_cost: '5140.86',
  issues: [],
};

describe('BudgetMobilizationPageComponent', () => {
  let fixture: ComponentFixture<BudgetMobilizationPageComponent>;
  let component: BudgetMobilizationPageComponent;
  let http: HttpTestingController;

  const text = (): string => fixture.nativeElement.textContent;
  const element = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const type = (selector: string, value: string) => {
    const input = element<HTMLInputElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  function setup(permissions: string[]): void {
    TestBed.configureTestingModule({
      imports: [BudgetMobilizationPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '1' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({
      id: '1', email: 'orc@example.com', is_active: true, is_superuser: false, permissions,
    } as never);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetMobilizationPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const flushGet = (body: ApiBudgetMobilization = REPORT) => {
    const request = http.expectOne((r) => r.url === GET_URL);
    expect(request.request.params.get('budget_id')).toBe('1');
    request.flush(body);
    fixture.detectChanges();
  };

  const WRITER = [
    'budget-engine/consultar-mobilizacao-orcamento',
    'budget-engine/gravar-mobilizacao-orcamento',
  ];

  afterEach(() => http.verify());

  it('lê números digitados em pt-BR', () => {
    setup(WRITER);
    flushGet();
    expect(decimalValue('', 3)).toBe('0');
    expect(decimalValue('85,5', 3)).toBe('85.5');
    expect(decimalValue('1.234,5', 3)).toBe('1234.5');
    expect(decimalValue('1,23', 1)).toBeNull();
    expect(decimalValue('abc', 2)).toBeNull();
  });

  it('mostra rota e equipamentos sem cards de resumo ou colunas de custos', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="mobilization-summary"]')).toBeNull();
    expect(element('[data-testid="mobilization-total"]')).toBeNull();
    expect(element<HTMLInputElement>('[data-testid="km-pv"]').value).toBe('80');
    expect(element<HTMLInputElement>('[data-testid="speed-pv"]').value).toBe('40');
    const table = element('[data-testid="equipments-table"]').textContent ?? '';
    expect(table).toContain('Motoniveladora');
    expect(table).toContain('Caminhão basculante');
    expect(table).not.toContain('CHP / CHI');
    expect(table).not.toContain('Por viagem');
    expect(table).not.toContain('Mob. + desmob.');
    expect(table).not.toContain('4.340,86');
    expect(table).not.toContain('Ações');
    // Por meios próprios não tem transportador.
    expect(element('[data-testid="transporter-E9571"]')).toBeNull();
    expect(text()).toContain('Tempo de ida: 2,00 h');
  }));

  it('grava rota e só os equipamentos alterados', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    type('[data-testid="km-pv"]', '85,5');
    type('[data-testid="quantity-E9524"]', '2');
    tick();
    fixture.detectChanges();
    const transporter = element<HTMLSelectElement>('[data-testid="transporter-E9524"]');
    transporter.value = 'E9666';
    transporter.dispatchEvent(new Event('change'));
    tick();
    fixture.detectChanges();

    element<HTMLButtonElement>('[data-testid="save-mobilization"]').click();
    const request = http.expectOne(SAVE_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({
        budget_id: 1,
        km_pv: '85.5',
        speed_pv: '40',
        loading_hours: '1',
        default_transporter_code: 'E9665',
        equipments: [{ code: 'E9524', quantity: 2, mode: 'TRANSPORTED', transporter_code: 'E9666' }],
      }),
    );
    request.flush(REPORT);
    fixture.detectChanges();
    expect(text()).toContain('Mobilização gravada.');
    expect(component.hasChanges).toBeFalse();
  }));

  it('não grava velocidade zero nem quantidade inválida', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    type('[data-testid="speed-ln"]', '0');
    tick();
    fixture.detectChanges();
    expect(element<HTMLButtonElement>('[data-testid="save-mobilization"]').disabled).toBeTrue();
    type('[data-testid="speed-ln"]', '15');
    type('[data-testid="quantity-E9524"]', 'dois');
    tick();
    fixture.detectChanges();
    expect(element<HTMLButtonElement>('[data-testid="save-mobilization"]').disabled).toBeTrue();
    expect(element('[data-testid="quantity-E9524"]').classList).toContain('invalid');
  }));

  it('não exibe ações por equipamento na tabela', () => {
    setup(WRITER);
    flushGet({
      ...REPORT,
      equipments: [equipment({ default: false, quantity: 3 })],
    });
    expect(element('[data-testid="reset-E9524"]')).toBeNull();
    expect(element('[data-testid="equipments-table"] .actions')).toBeNull();
  });

  it('origem pelo local cadastrado nas ocorrências', () => {
    setup([...WRITER, 'budget-engine/listar-locais']);
    flushGet();
    http.expectOne((r) => r.url === LOCATIONS_URL).flush([
      {
        id: 4, supplier: 1, name: 'Canteiro', municipality: 'Sobradinho', state: 'DF', active: true,
        materials: [], natures: [],
      },
    ]);
    fixture.detectChanges();
    component.chooseLocation(4);
    expect(component.routeDraft?.origin).toBe('Canteiro — Sobradinho/DF');
    expect(component.routeDirty).toBeTrue();
  });

  it('Revisor só consulta', fakeAsync(() => {
    setup(['budget-engine/consultar-mobilizacao-orcamento']);
    flushGet();
    tick();
    fixture.detectChanges();
    expect(element('[data-testid="read-only-profile"]')).not.toBeNull();
    expect(element('[data-testid="save-mobilization"]')).toBeNull();
    expect(element<HTMLInputElement>('[data-testid="km-pv"]').disabled).toBeTrue();
  }));

  it('mostra as pendências e deixa o total vazio sem preço', () => {
    setup(WRITER);
    flushGet({
      ...REPORT,
      complete: false,
      total_cost: null,
      issues: [
        { code: 'MOBILIZATION_PRICE_MISSING', severity: 'CRITICAL', entity: 'MobilizationEquipment', entity_id: 'E9524', message: 'E9524: falta o CHP do transportador no pricebook.' },
      ] as never,
    });
    expect(text()).toContain('falta o CHP do transportador');
    expect(element('[data-testid="mobilization-total"]')).toBeNull();
    expect(element('[data-testid="mobilization-summary"]')).toBeNull();
  });

  it('cria a composição sem outras mudanças e mostra o código, o serviço e os avisos', fakeAsync(() => {
    setup(WRITER);
    flushGet();
    expect(element('[data-testid="composition-empty"]')).not.toBeNull();
    expect(element('[data-testid="update-composition"]')).toBeNull(); // virou parte do recalcular
    const button = element<HTMLButtonElement>('[data-testid="recalculate"]');
    expect(button.getAttribute('aria-label')).toBe('Recalcular e criar composição');
    // Gravar mobilização fica ao lado do recalcular.
    expect(button.nextElementSibling?.getAttribute('data-testid')).toBe('save-mobilization');
    button.click();
    const refreshed = http.expectOne((r) => r.url === GET_URL);
    expect(refreshed.request.params.get('refresh')).toBeTruthy();
    refreshed.flush(REPORT);
    const request = http.expectOne(SAVE_URL);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ budget_id: 1 });
    request.flush({
      ...REPORT,
      composition: {
        main_id: 7, main_code: 'PC-0003', description: 'Mobilização e desmobilização de equipamentos',
        service_id: 9, service_code: 'MOB', in_budget: true, created: true,
        messages: ['Mobilização incluída no plano de trabalho Ano 1 com quantidade 1.'],
      },
    });
    tick();
    fixture.detectChanges();
    expect(text()).toContain('Mobilização recalculada. Composição PC-0003 criada.');
    const card = element('[data-testid="mobilization-composition"]').textContent ?? '';
    expect(card).toContain('Serviço MOB');
    expect(card).toContain('plano de trabalho Ano 1');
    expect(element<HTMLAnchorElement>('[data-testid="composition-link"]').getAttribute('href'))
      .toBe('/itens-proprios/7/estrutura');
    expect(element('[data-testid="recalculate"]').getAttribute('aria-label')).toBe('Recalcular e atualizar composição');
  }));

  it('Revisor só recalcula, sem gravar nem mexer na composição', () => {
    setup(['budget-engine/consultar-mobilizacao-orcamento']);
    flushGet();
    expect(element('[data-testid="update-composition"]')).toBeNull();
    expect(element('[data-testid="recalculate"]').getAttribute('aria-label')).toBe('Recalcular');
    element<HTMLButtonElement>('[data-testid="recalculate"]').click();
    http.expectOne((r) => r.url === GET_URL).flush(REPORT);
    http.expectNone(SAVE_URL);
    expect(element('[data-testid="mobilization-composition"]')).not.toBeNull();
  });
});
