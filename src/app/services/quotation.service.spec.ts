import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';

import { integrationUrl } from '../core/api/api-url';
import {
  ApiBudgetQuotationList,
  ApiQuotation,
  ApiQuotationList,
  QuotationList,
  UnitMassSuggestion,
} from '../models/quotation.models';
import { QuotationService } from './quotation.service';

const budgetUrl = (operation: string) =>
  integrationUrl('budget-engine', operation);
const pricebookUrl = (operation: string) =>
  integrationUrl('pricebook-engine', operation);

export const apiQuotation = (
  overrides: Partial<ApiQuotation> = {},
): ApiQuotation => ({
  id: 1,
  material: { id: 10, code: 'M0084', description: 'Areia média', unit: 'm³' },
  supplier: { id: 2, name: 'Areal Lemos', cnpj: '' },
  supplier_location: {
    id: 3,
    name: 'Porto de areia',
    municipality: 'Goiânia',
    state: 'GO',
  },
  quoted_at: '2024-05-10',
  valid_until: '2024-06-10',
  is_expired: true,
  unit_price: '110.0000',
  unit: 'm³',
  status: 'VALID',
  source_document: 'Proposta 12',
  notes: '',
  in_use: false,
  adjustment_index: { id: 6, name: 'IGP-DI (ago/1994 = 100)' },
  unit_conversion: null,
  adjustment: {
    index_id: 6,
    index_name: 'IGP-DI (ago/1994 = 100)',
    quotation_month: '2024-05-01',
    target_month: '2023-07-01',
    quotation_index: '1100.000',
    target_index: '1000.000',
    factor: '0.909091',
    adjusted_unit_price: '100.0000',
    error: null,
  },
  sicro: {
    uf: 'GO',
    data_base: '2023-07-01',
    unit: 'm³',
    unit_price: '80.0000',
    comparable: true,
    difference: '20.0000',
    difference_percent: '25.00',
  },
  ...overrides,
});

describe('QuotationService', () => {
  let service: QuotationService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    service = TestBed.inject(QuotationService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista com comparação e formata reajuste e SICRO', () => {
    let result: QuotationList | undefined;
    service
      .list({
        search: ' areia ',
        status: 'VALID',
        uf: 'GO',
        dataBase: '2023-07-01',
      })
      .subscribe((list) => (result = list));

    const request = http.expectOne(
      (r) => r.url === budgetUrl('listar-cotacoes'),
    );
    expect(request.request.params.get('search')).toBe('areia');
    expect(request.request.params.get('status')).toBe('VALID');
    expect(request.request.params.get('compare_uf')).toBe('GO');
    expect(request.request.params.get('compare_data_base')).toBe('2023-07-01');

    const body: ApiQuotationList = {
      compare: { uf: 'GO', data_base: '2023-07-01' },
      sicro_error: null,
      adjustment_error: null,
      results: [apiQuotation()],
    };
    request.flush(body);

    expect(result?.reference).toBe('GO · jul/2023');

    const row = result!.rows[0];
    expect(row.location).toBe('Porto de areia (Goiânia/GO)');
    expect(row.quotedAt).toBe('10/05/2024');
    expect(row.indexName).toBe('IGP-DI (ago/1994 = 100)');
    expect(row.adjustment?.months).toBe('mai/2024 → jul/2023');
    expect(row.adjustment?.factor).toBe('0,909091');
    expect(row.adjustment?.adjustedPrice).toContain('100,00');
    expect(row.sicro?.direction).toBe('above');
    expect(row.sicro?.percent).toBe('+25,00%');
  });

  it('formata a conversão de unidades (base SICRO)', () => {
    let result: QuotationList | undefined;
    service.list().subscribe((list) => (result = list));
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: null,
        sicro_error: null,
        adjustment_error: null,
        results: [
          apiQuotation({
            unit: 't',
            unit_conversion: {
              factor: '1.500000',
              from_unit: 't',
              to_unit: 'm³',
              converted_unit_price: '165.0000',
            },
          }),
          apiQuotation({ id: 2 }),
        ],
      });

    const conversion = result!.rows[0].conversion;
    expect(conversion?.factor).toBe('1,500000');
    expect(conversion?.equivalence).toBe('1 m³ = 1,5 t');
    expect(conversion?.convertedPrice).toContain('165,00');
    expect(result!.rows[1].conversion).toBeNull();
  });

  it('sem UF e data-base não pede comparação', () => {
    service.list({ uf: 'GO' }).subscribe();
    const request = http.expectOne(
      (r) => r.url === budgetUrl('listar-cotacoes'),
    );
    expect(request.request.params.has('compare_uf')).toBeFalse();
    request.flush({
      compare: null,
      sicro_error: null,
      adjustment_error: null,
      results: [],
    });
  });

  it('cria, cancela e exclui pelas operações do gateway', () => {
    service
      .create({
        supplier_location_id: 3,
        material_code: 'M0084',
        quoted_at: '2024-05-10',
        valid_until: null,
        unit_price: '110.00',
        source_document: '',
        notes: '',
        adjustment_index_id: 6,
      })
      .subscribe();
    const create = http.expectOne(budgetUrl('criar-cotacao'));
    expect(create.request.method).toBe('POST');
    expect(create.request.body.adjustment_index_id).toBe(6);
    create.flush(apiQuotation());

    service.setStatus(1, 'CANCELLED').subscribe();
    const patch = http.expectOne(
      (r) => r.url === budgetUrl('atualizar-cotacao'),
    );
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.params.get('quotation_id')).toBe('1');
    expect(patch.request.body).toEqual({ status: 'CANCELLED' });
    patch.flush(apiQuotation({ status: 'CANCELLED' }));

    service.delete(1).subscribe();
    const remove = http.expectOne(
      (r) => r.url === budgetUrl('excluir-cotacao'),
    );
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('lê a pesquisa do orçamento e vincula/desvincula', () => {
    let finalized: boolean | undefined;
    service
      .budgetQuotations(5)
      .subscribe((list) => (finalized = list.finalized));
    const request = http.expectOne(
      (r) => r.url === budgetUrl('listar-cotacoes-orcamento'),
    );
    expect(request.request.params.get('budget_id')).toBe('5');
    const body: ApiBudgetQuotationList = {
      budget_id: 5,
      budget_status: 'FINALIZED',
      compare: { uf: 'GO', data_base: '2023-07-01' },
      sicro_error: null,
      adjustment_error: null,
      results: [],
    };
    request.flush(body);
    expect(finalized).toBeTrue();

    service.addToBudget(5, 1).subscribe();
    const add = http.expectOne(budgetUrl('vincular-cotacao-orcamento'));
    expect(add.request.body).toEqual({ budget_id: 5, quotation_id: 1 });
    add.flush({});

    service.removeFromBudget(5, 9).subscribe();
    const remove = http.expectOne(
      (r) => r.url === budgetUrl('desvincular-cotacao-orcamento'),
    );
    expect(remove.request.params.get('link_id')).toBe('9');
    remove.flush(null);
  });

  it('lê a massa por unidade do material no SICRO', () => {
    let result: UnitMassSuggestion | null | undefined;
    service
      .unitMass('M0028', '2017-01-01')
      .subscribe((mass) => (result = mass));
    const request = http.expectOne(
      (r) => r.url === pricebookUrl('buscar-massas-unitarias'),
    );
    expect(request.request.params.get('code__in')).toBe('M0028');
    expect(request.request.params.get('data_base')).toBe('2017-01-01');
    request.flush({
      mass_unit: 't',
      results: [
        {
          code: 'M0028',
          unit: 'm³',
          mass_per_unit: '1.5',
          compositions: 40,
          precise: 38,
          agreeing: 38,
          consistent: true,
          data_base: '2023-07-01',
          substituted: true,
        },
      ],
    });
    expect(result).toEqual({
      code: 'M0028',
      unit: 'm³',
      tonsPerUnit: 1.5,
      consistent: true,
      compositions: 38,
      agreeing: 38,
      source: 'analítico SICRO jul/2023',
      substituted: true,
    });

    service.unitMass('M9999').subscribe((mass) => (result = mass));
    const empty = http.expectOne(
      (r) => r.url === pricebookUrl('buscar-massas-unitarias'),
    );
    expect(empty.request.params.has('data_base')).toBeFalse();
    empty.flush({ mass_unit: 't', results: [] });
    expect(result).toBeNull();
  });

  it('põe o IGP-DI primeiro nas séries', () => {
    let labels: string[] = [];
    let defaults: boolean[] = [];
    service.indexOptions().subscribe((options) => {
      labels = options.map((option) => option.label);
      defaults = options.map((option) => option.isDefault);
    });
    const request = http.expectOne(
      (r) => r.url === pricebookUrl('listar-indices-reajustamento'),
    );
    expect(request.request.params.get('active')).toBe('true');
    request.flush({
      results: [
        {
          id: 7,
          name: 'INCC',
          base_date: '1994-08-01',
          discontinued_after: null,
        },
        {
          id: 6,
          name: 'IGP-DI',
          base_date: '1994-08-01',
          discontinued_after: null,
        },
      ],
    });
    expect(labels).toEqual(['IGP-DI (ago/1994 = 100)', 'INCC (ago/1994 = 100)']);
    expect(defaults).toEqual([true, false]);
  });
});
