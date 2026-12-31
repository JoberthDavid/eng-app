import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ApiAdministrationLine, ApiLocalAdministration } from '../../services/local-administration.service';
import {
  BudgetLocalAdministrationPageComponent, decimalValue,
} from './budget-local-administration-page.component';

const GET_URL = integrationUrl('budget-engine', 'consultar-administracao-local');
const SAVE_URL = integrationUrl('budget-engine', 'atualizar-administracao-local');
const ESTIMATE_URL = integrationUrl('budget-engine', 'estimar-mao-de-obra-administracao-local');
const COMPOSITION_URL = integrationUrl('budget-engine', 'criar-composicao-administracao-local');

const line = (values: Partial<ApiAdministrationLine>): ApiAdministrationLine => ({
  key: 'fixed.P9819', parcel: 'FIXED', parcel_label: 'Fixa', kind: 'LABOR', reference_code: 'P9819', code: 'P9819',
  description: 'Engenheiro supervisor', source: 'Tabela 6', reference_quantity: 0.25, quantity: 0.25,
  adjusted: false, justification: '', driver_included: false, unit: 'mês', total: 3, priced: true,
  reference_priced: true, equivalents: [], ...values,
});

const BUS = line({
  key: 'fixed.E9239', kind: 'VEHICLE', reference_code: 'E9239', code: 'E9239', description: 'Miniônibus',
  reference_quantity: 1, quantity: 1, unit: 'h', total: 2189.88, priced: false, reference_priced: false,
  equivalents: [{ code: 'E9560', description: 'Ônibus (com motorista)', with_driver: true, priced: true }],
});

const DATA: ApiLocalAdministration = {
  budget_id: 1, budget_status: 'DRAFT', quantity_source: 'BUDGET', source_file_uf: 'DF',
  monetary_base_date: '2017-01-01', duration_months: 12, segment_length_km: 150, segment_length_source: 'SNV',
  dual_carriageway_km: 0, third_lane_km: 0, manual_lane_km: null, lane_km: 300, linked_coefficient: 1.5,
  workers_source: 'ESTIMATE', manual_workers: null, workers_basis: 'MEAN', estimated_workers: null,
  estimated_at: null, peak_workers: null, laboratory_teams: 0, forestry_teams: 0, miscellaneous: 0.05,
  price_error: '', lines: [line({}), BUS], controls: [],
  services: [{ id: 7, code: 'S1', description: 'CBUQ', unit: 't', quantity: 6100 }],
  families: [
    { key: '33.01', group: 'Laboratório de asfalto', name: 'CBUQ', unit: 'm³', source: 'Tabela 33', needs_production: false },
    { key: '44.01', group: 'Manejo florestal', name: 'Roçada', unit: 'ha', source: 'Tabela 44', needs_production: true },
  ],
  extra_options: [{ code: 'P9827', description: 'Vigia', kind: 'LABOR', priced: true }],
  composition: {
    id: null, code: null, description: null, service_code: null, missing: ['a mão de obra ordinária'],
    can_create: true, outdated: false,
  },
};

describe('BudgetLocalAdministrationPageComponent', () => {
  let fixture: ComponentFixture<BudgetLocalAdministrationPageComponent>;
  let http: HttpTestingController;

  function setup(data = DATA, permissions = [
    'budget-engine/consultar-administracao-local', 'budget-engine/atualizar-administracao-local',
  ]): void {
    TestBed.configureTestingModule({
      imports: [BudgetLocalAdministrationPageComponent],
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
    fixture = TestBed.createComponent(BudgetLocalAdministrationPageComponent);
    fixture.detectChanges();
    http.expectOne((r) => r.url === GET_URL && r.params.get('budget_id') === '1').flush(data);
    fixture.detectChanges();
  }

  const find = <T extends HTMLElement = HTMLElement>(id: string) =>
    fixture.nativeElement.querySelector(`[data-testid="${id}"]`) as T;
  const button = (id: string) => find<HTMLButtonElement>(id);

  function click(id: string): void {
    button(id).click();
    fixture.detectChanges();
  }

  function type(id: string, value: string): void {
    const input = find<HTMLInputElement>(id);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function respond(url: string, data: ApiLocalAdministration) {
    const request = http.expectOne((r) => r.url === url);
    request.flush(data);
    fixture.detectChanges();
    return request.request;
  }

  afterEach(() => http.verify());

  it('valida os decimais digitados', () => {
    expect(decimalValue('', 3)).toBeNull();
    expect(decimalValue('1.250,5', 3)).toBe('1250.5');
    expect(decimalValue('0', 3, true)).toBeUndefined();
    expect(decimalValue('-1', 3)).toBeUndefined();
    expect(decimalValue('1,2345', 3)).toBeUndefined();
  });

  it('mostra o dimensionamento, avisa o código sem preço e só libera as caixas no lápis', () => {
    setup();
    expect(find('administration-coefficient').textContent).toContain('1,50');
    expect(find('administration-unpriced').textContent).toContain('E9239');
    expect(find('administration-quantity-fixed.P9819')).toBeNull();
    expect(find<HTMLInputElement>('administration-dual').disabled).toBeTrue();
    click('administration-edit');
    expect(find<HTMLInputElement>('administration-dual').disabled).toBeFalse();
    expect(find('administration-quantity-fixed.P9819')).not.toBeNull();
  });

  it('exige justificativa para a quantidade, mas não para o equivalente', () => {
    setup();
    click('administration-edit');
    choose(find<HTMLSelectElement>('administration-substitute-fixed.E9239'), 'E9560');
    expect(button('administration-save').disabled).toBeFalse();
    type('administration-quantity-fixed.P9819', '0,5');
    expect(find('administration-invalid').textContent).toContain('Justifique');
    expect(button('administration-save').disabled).toBeTrue();
    type('administration-justification-fixed.P9819', 'Edital');
    type('administration-dual', '10');
    click('administration-save');
    const body = respond(SAVE_URL, DATA).body;
    expect(body.dual_carriageway_km).toBe('10');
    expect(body.manual_lane_km).toBeNull();
    expect(body.adjustments).toEqual([
      { key: 'fixed.P9819', quantity: '0.5', substitute_code: '', justification: 'Edital' },
      { key: 'fixed.E9239', quantity: null, substitute_code: 'E9560', justification: '' },
    ]);
    const composition = { ...DATA.composition, id: 5, code: 'ADM-1', missing: [], messages: ['Composição criada.'] };
    respond(COMPOSITION_URL, { ...DATA, composition });
    expect(find('administration-composition-link').textContent).toContain('ADM-1');
    expect(find('administration-composition-message').textContent).toContain('Composição criada.');
  });

  it('grava sem criar a composição quando falta dado', () => {
    const missing = { ...DATA, duration_months: null, composition: { ...DATA.composition, can_create: false, missing: ['o prazo da obra'] } };
    setup(missing);
    expect(find('administration-missing').textContent).toContain('o prazo da obra');
    expect(button('administration-save').disabled).toBeTrue();
    click('administration-edit');
    choose(find<HTMLSelectElement>('administration-source'), 'MANUAL');
    expect(find('administration-invalid')).not.toBeNull();
    type('administration-workers', '30');
    choose(find<HTMLSelectElement>('administration-basis'), 'PEAK');
    click('administration-save');
    const body = respond(SAVE_URL, missing).body;
    expect([body.workers_source, body.manual_workers, body.workers_basis]).toEqual(['MANUAL', '30', 'PEAK']);
  });

  it('associa o serviço à família, pede a conversão e a produção florestal', () => {
    setup();
    click('administration-edit');
    click('administration-control-add');
    const selects = () => Array.from(find('administration-control-0').querySelectorAll('select'));
    choose(selects()[0], '7');
    choose(selects()[1], '33.01');
    expect(find('administration-control-0').textContent).toContain('informe a conversão');
    choose(selects()[1], '44.01');
    expect(find('administration-invalid').textContent).toContain('produção horária');
    choose(selects()[1], '33.01');
    const factor = find('administration-control-0').querySelector('input') as HTMLInputElement;
    factor.value = '0,416667';
    factor.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(find('administration-control-0').textContent).not.toContain('informe a conversão');
    click('administration-save');
    expect(respond(SAVE_URL, DATA).body.controls).toEqual([
      { service_id: 7, family: '33.01', conversion_factor: '0.416667', hourly_production: null },
    ]);
    respond(COMPOSITION_URL, DATA);
  });

  it('inclui função extra com justificativa e cancela sem gravar', () => {
    setup();
    click('administration-edit');
    choose(find<HTMLSelectElement>('administration-extra-add'), 'P9827');
    expect(find('administration-line-extra.P9827')).not.toBeNull();
    expect(button('administration-save').disabled).toBeTrue();
    type('administration-justification-extra.P9827', 'Canteiro isolado');
    expect(button('administration-save').disabled).toBeFalse();
    click('administration-cancel');
    expect(find('administration-line-extra.P9827')).toBeNull();
  });

  it('estima a mão de obra e mostra o erro da API', () => {
    setup();
    click('administration-estimate-run');
    respond(ESTIMATE_URL, { ...DATA, estimated_workers: 10.65, estimated_at: '2026-12-31T12:00:00Z' });
    expect(find('administration-estimate').textContent).toContain('10,65');
    click('administration-estimate-run');
    http.expectOne((r) => r.url === ESTIMATE_URL).flush({ detail: 'Sem cronograma.' }, { status: 400, statusText: 'x' });
    fixture.detectChanges();
    expect(find('administration-error').textContent).toContain('Sem cronograma.');
  });

  it('fica somente para consulta sem permissão ou com o orçamento finalizado', () => {
    setup(DATA, ['budget-engine/consultar-administracao-local']);
    expect(find('administration-read-only')).not.toBeNull();
    expect(button('administration-edit')).toBeNull();
    expect(button('administration-estimate-run')).toBeNull();
  });
});
