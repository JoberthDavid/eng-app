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

import { integrationUrl } from '../../../core/api/api-url';
import { ApiBudgetQuotationList } from '../../../models/quotation.models';
import { apiQuotation } from '../../../services/quotation.service.spec';
import {
  MaterialsQuotationPageComponent,
  normalizePrice,
  suggestedConversion,
} from './materials-quotation-page.component';
import { UnitMassSuggestion } from '../../../models/quotation.models';
import { AuthService } from '../../../core/auth/auth.service';
import { ConfirmDialogService } from '../../../core/dialog/confirm-dialog.service';

const budgetUrl = (operation: string) =>
  integrationUrl('budget-engine', operation);
const pricebookUrl = (operation: string) =>
  integrationUrl('pricebook-engine', operation);

function setup(query: Record<string, string> = {}) {
  TestBed.configureTestingModule({
    imports: [MaterialsQuotationPageComponent],
    providers: [
      provideHttpClient(withXhr()),
      provideHttpClientTesting(),
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: convertToParamMap(query) } },
      },
    ],
  });

  const fixture: ComponentFixture<MaterialsQuotationPageComponent> =
    TestBed.createComponent(MaterialsQuotationPageComponent);
  const http = TestBed.inject(HttpTestingController);
  return { fixture, component: fixture.componentInstance, http };
}

const BUDGET: ApiBudgetQuotationList = {
  budget_id: 5,
  budget_status: 'DRAFT',
  compare: { uf: 'GO', data_base: '2023-07-01' },
  sicro_error: null,
  adjustment_error: null,
  results: [],
};

const MASS_URL = pricebookUrl('buscar-massas-unitarias');

/** Resposta da massa por unidade: areia, 1,5 t/m³, no analítico de 07/2023. */
const massBody = (
  results: object[] = [
    {
      code: 'M0084',
      unit: 'm³',
      mass_per_unit: '1.5',
      compositions: 40,
      precise: 38,
      agreeing: 38,
      consistent: true,
      data_base: '2023-07-01',
      substituted: false,
    },
  ],
) => ({ mass_unit: 't', results });

describe('suggestedConversion', () => {
  const sand: UnitMassSuggestion = {
    code: 'M0028',
    unit: 'm³',
    tonsPerUnit: 1.5,
    consistent: true,
    compositions: 38,
    agreeing: 38,
    source: 'analítico SICRO 07/2023',
    substituted: false,
  };

  it('sem permissão de gravar, a lista fica só para consulta', fakeAsync(() => {
    const { fixture, http } = setup();
    TestBed.inject(AuthService).user.set({
      id: '3',
      email: 'rev@example.com',
      is_active: true,
      is_superuser: false,
      permissions: ['budget-engine/listar-cotacoes'],
    } as never);
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === pricebookUrl('listar-arquivos-base'))
      .flush({
        count: 1,
        results: [{ id: 2, uf: 'DF', data_base: '2023-07-01' }],
      });
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: { uf: 'DF', data_base: '2023-07-01' },
        sicro_error: null,
        adjustment_error: null,
        results: [apiQuotation({ status: 'VALID', in_use: false })],
      });
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.textContent).toContain('M0084');
    expect(element.querySelector('[data-testid="new-quotation"]')).toBeNull();
    expect(element.textContent).not.toContain('Excluir');
    expect(element.textContent).not.toContain('Cancelar');
    expect(element.querySelector('[title="Cancelar"]')).toBeNull();
  }));

  it('sugere só para cotação em massa contra SICRO em outra unidade', () => {
    expect(suggestedConversion('t', sand)).toBe(1.5);
    expect(suggestedConversion(' T ', sand)).toBe(1.5);
    expect(suggestedConversion('kg', sand)).toBe(1500);
    expect(suggestedConversion('m³', sand)).toBeNull();
    expect(
      suggestedConversion('t', { ...sand, unit: 'kg', tonsPerUnit: 0.001 }),
    ).toBeNull();
    expect(suggestedConversion('t', { ...sand, consistent: false })).toBeNull();
    expect(suggestedConversion('t', null)).toBeNull();
  });
});

describe('normalizePrice', () => {
  it('aceita vírgula ou ponto decimal', () => {
    expect(normalizePrice('1.234,56')).toBe('1234.56');
    expect(normalizePrice(' 110.5 ')).toBe('110.5');
  });
});

describe('MaterialsQuotationPageComponent', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('sem orçamento compara com a UF e a data-base mais recentes', fakeAsync(() => {
    const { fixture, http } = setup();
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === pricebookUrl('listar-arquivos-base'))
      .flush({
        count: 2,
        results: [
          { id: 1, uf: 'GO', data_base: '2023-07-01' },
          { id: 2, uf: 'DF', data_base: '2017-01-01' },
        ],
      });
    tick();

    const list = http.expectOne((r) => r.url === budgetUrl('listar-cotacoes'));
    expect(list.request.params.get('compare_uf')).toBe('DF');
    expect(list.request.params.get('compare_data_base')).toBe('2023-07-01');
    list.flush({
      compare: { uf: 'DF', data_base: '2023-07-01' },
      sicro_error: null,
      adjustment_error: 'Índice IGP-DI de 05/2024 ainda não publicado.',
      results: [apiQuotation()],
    });
    fixture.detectChanges();

    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('Reajuste indisponível');
    expect(text).toContain('M0084');
    expect(text).toContain('fator 0,909091');
    expect(text).toContain('▲');
    expect(text).toContain('+25,00%');
    expect(text).toContain('Vencida');
    // Sem orçamento, não oferece o vínculo.
    expect(text).not.toContain('Usar no orçamento');
    expect(fixture.nativeElement.querySelector('[title="Usar no orçamento"]')).toBeNull();
  }));

  it('com orçamento usa a base dele e vincula a cotação', fakeAsync(() => {
    const { fixture, component, http } = setup({ orcamento: '5' });
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush(BUDGET);
    tick();
    const list = http.expectOne((r) => r.url === budgetUrl('listar-cotacoes'));
    expect(list.request.params.get('compare_uf')).toBe('GO');
    list.flush({
      compare: BUDGET.compare,
      sicro_error: null,
      adjustment_error: null,
      results: [apiQuotation()],
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="compare-base"]')
        .textContent,
    ).toContain('GO · jul/2023');

    const button = [...fixture.nativeElement.querySelectorAll('button')].find(
      (item: HTMLButtonElement) =>
        item.getAttribute('title') === 'Usar no orçamento',
    ) as HTMLButtonElement;
    expect(button).toBeTruthy();
    button.click();

    const add = http.expectOne(
      (r) => r.url === budgetUrl('vincular-cotacao-orcamento'),
    );
    expect(add.request.body).toEqual({ budget_id: 5, quotation_id: 1 });
    add.flush({});

    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush({
        ...BUDGET,
        results: [
          {
            id: 9,
            quotation_id: 1,
            material_code: 'M0084',
            material_description: 'Areia média',
            supplier_name: 'Areal Lemos',
            supplier_cnpj: '',
            location_name: 'Porto de areia',
            municipality: 'Goiânia',
            state: 'GO',
            quoted_at: '2024-05-10',
            valid_until: null,
            unit_price: '110.0000',
            unit: 'm³',
            source_document: '',
            notes: '',
            associated_at: '2026-12-12T10:00:00Z',
            adjustment_index: null,
            unit_conversion: null,
            adjustment: null,
            sicro: null,
          },
        ],
      });
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [apiQuotation({ in_use: true })],
      });
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === budgetUrl('listar-valores-insumo'))
      .flush({ budget_id: 5, budget_status: 'DRAFT', results: [] });
    fixture.detectChanges();
    expect(component.isInBudget(component.rows[0])).toBeTrue();
    const text: string = fixture.nativeElement.textContent;
    expect(text).toContain('No orçamento');
    expect(text).not.toContain('Usar no orçamento');
    expect(fixture.nativeElement.querySelector('[title="Usar no orçamento"]')).toBeNull();
    // Em uso: não pode ser excluída.
    expect(text).not.toContain('Excluir');
  }));

  it('cria a cotação com a série padrão (IGP-DI)', fakeAsync(() => {
    const { fixture, component, http } = setup({ orcamento: '5' });
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush(BUDGET);
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });

    component.openForm();
    http
      .expectOne(budgetUrl('listar-locais'))
      .flush([
        {
          id: 3,
          supplier: 2,
          name: 'Porto de areia',
          municipality: 'Goiânia',
          state: 'GO',
          active: true,
        },
      ]);
    http
      .expectOne(budgetUrl('listar-fornecedores'))
      .flush([
        { id: 2, legal_name: 'Areal Lemos Ltda', trade_name: 'Areal Lemos' },
      ]);
    http
      .expectOne((r) => r.url === pricebookUrl('listar-indices-reajustamento'))
      .flush({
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
    fixture.detectChanges();

    expect(component.locations[0].label).toBe(
      'Areal Lemos — Porto de areia (Goiânia/GO)',
    );
    expect(component.form.controls.indexId.value).toBe(6);

    // Sem material, não envia.
    component.submit();
    expect(component.formError).toContain('material');

    component.selectMaterial({
      code: 'M0084',
      description: 'Areia média',
      unit: 'm³',
    });
    http.expectOne((r) => r.url === MASS_URL).flush(massBody());
    // Mesma unidade do SICRO: nada a sugerir.
    expect(component.form.controls.conversionFactor.value).toBe('');
    component.form.patchValue({
      locationId: 3,
      quotedAt: '2024-05-10',
      unitPrice: '110,50',
    });
    component.submit();

    const create = http.expectOne(budgetUrl('criar-cotacao'));
    expect(create.request.body).toEqual(
      jasmine.objectContaining({
        supplier_location_id: 3,
        material_code: 'M0084',
        quoted_at: '2024-05-10',
        unit_price: '110.50',
        unit: 'm³',
        adjustment_index_id: 6,
        unit_conversion_factor: null,
      }),
    );
    create.flush(apiQuotation());
    tick();

    expect(component.formOpen).toBeFalse();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [apiQuotation()],
      });
  }));

  it('envia a conversão de unidades e avisa quando falta', fakeAsync(() => {
    const { fixture, component, http } = setup({ orcamento: '5' });
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush(BUDGET);
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });

    component.openForm();
    http.expectOne(budgetUrl('listar-locais')).flush([]);
    http.expectOne(budgetUrl('listar-fornecedores')).flush([]);
    http
      .expectOne((r) => r.url === pricebookUrl('listar-indices-reajustamento'))
      .flush({ results: [] });

    component.selectMaterial({
      code: 'M0084',
      description: 'Areia média',
      unit: 'm³',
    });
    // Material que o SICRO não transporta: sem sugestão.
    http.expectOne((r) => r.url === MASS_URL).flush(massBody([]));
    component.form.patchValue({ unit: 't' });
    fixture.detectChanges();
    expect(component.needsConversion).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Quantos t há em 1 m³');

    component.form.patchValue({
      locationId: 3,
      unitPrice: '110',
      conversionFactor: '1,5',
    });
    expect(component.needsConversion).toBeFalse();
    component.submit();

    const create = http.expectOne(budgetUrl('criar-cotacao'));
    expect(create.request.body.unit).toBe('t');
    expect(create.request.body.unit_conversion_factor).toBe('1.5');
    create.flush(apiQuotation());
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });
  }));

  it('sugere a conversão pelo SICRO sem sobrescrever o valor digitado', fakeAsync(() => {
    const { fixture, component, http } = setup({ orcamento: '5' });
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush({
        ...BUDGET,
        compare: { uf: 'GO', data_base: '2023-07-01' },
      });
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });

    component.openForm();
    http.expectOne(budgetUrl('listar-locais')).flush([]);
    http.expectOne(budgetUrl('listar-fornecedores')).flush([]);
    http
      .expectOne((r) => r.url === pricebookUrl('listar-indices-reajustamento'))
      .flush({ results: [] });

    const factor = component.form.controls.conversionFactor;
    component.selectMaterial({
      code: 'M0084',
      description: 'Areia média',
      unit: 'm³',
    });
    const mass = http.expectOne((r) => r.url === MASS_URL);
    // Usa a data-base do orçamento.
    expect(mass.request.params.get('code__in')).toBe('M0084');
    expect(mass.request.params.get('data_base')).toBe('2023-07-01');
    mass.flush(massBody());

    component.form.patchValue({ unit: 't' });
    expect(factor.value).toBe('1,5');
    expect(component.factorIsSuggested).toBeTrue();
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="mass-suggestion"]')
        .textContent,
    ).toContain(
      'Sugerido pelo analítico SICRO jul/2023: 1,5 t por m³ (38 composições)',
    );

    component.form.patchValue({ unit: 'kg' });
    expect(factor.value).toBe('1500');

    // Voltando à unidade do SICRO, a sugestão sai.
    component.form.patchValue({ unit: 'm³' });
    expect(factor.value).toBe('');

    // Valor digitado pelo usuário não é trocado.
    factor.setValue('1,62');
    component.form.patchValue({ unit: 't' });
    expect(factor.value).toBe('1,62');
    expect(component.factorIsSuggested).toBeFalse();

    // Trocar o material limpa a sugestão, mas não o valor digitado.
    component.clearMaterial();
    expect(component.massSuggestion).toBeNull();
    expect(factor.value).toBe('1,62');
    // A busca de materiais (debounce) com o campo vazio não consulta nada.
    tick(300);
  }));

  it('mostra o frete até a obra e grava os km da cotação', fakeAsync(() => {
    const link = {
      id: 9,
      quotation_id: 1,
      material_code: 'M0028',
      material_description: 'Areia média',
      supplier_name: 'Areal Lemos',
      supplier_cnpj: '',
      location_name: 'Porto de areia',
      municipality: 'Goiânia',
      state: 'GO',
      quoted_at: '2024-05-10',
      valid_until: null,
      unit_price: '88.000000',
      unit: 'm³',
      source_document: '',
      notes: '',
      associated_at: '2026-12-12T10:00:00Z',
      adjustment_index: null,
      unit_conversion: null,
      adjustment: null,
      sicro: {
        uf: 'GO',
        data_base: '2023-07-01',
        unit: 'm³',
        unit_price: '80.0000',
        comparable: true,
        difference: '0.0000',
        difference_percent: '0.00',
      },
      transport: {
        destination: '',
        km: { LN: '0.000', RP: '0.000', PV: '0.000', FO: '0.000' },
        source: 'BUDGET' as const,
        applied: {
          destination: 'Obra',
          km: { LN: '0.000', RP: '0.000', PV: '20.000', FO: '0.000' },
        },
        suggestion: {
          origin: 'Areal',
          destination: 'Obra',
          km: { LN: '0.000', RP: '0.000', PV: '20.000', FO: '0.000' },
          services: 1,
        },
        mass_per_unit: '1.5',
        mass_data_base: '2023-07-01',
        mass_substituted: false,
        lines: [
          {
            via: 'PV' as const,
            km: '20.000',
            transport_code: '5914374',
            transport_description: 'Transporte pavimentado',
            unit_cost: '1.00',
            cost_per_ton: '20.0000',
          },
        ],
        cost_per_ton: '20.0000',
        cost_per_unit: '30.0000',
        delivered_unit_price: '110.0000',
        error: null,
      },
    };
    const { fixture, component, http } = setup({ orcamento: '5' });
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush({ ...BUDGET, results: [link] });
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === budgetUrl('listar-valores-insumo'))
      .flush({ budget_id: 5, budget_status: 'DRAFT', results: [] });
    fixture.detectChanges();

    const freight: string = fixture.nativeElement.querySelector(
      '[data-testid="freight"]',
    ).textContent;
    expect(freight).toContain('30,00');
    expect(freight).toContain('PV 20 km');
    expect(freight).toContain('até Obra');
    expect(freight).toContain('rota do orçamento');
    expect(freight).toContain('1,5 t/m³');
    expect(
      fixture.nativeElement.querySelector('[data-testid="delivered"]')
        .textContent,
    ).toContain('110,00');

    const row = component.budget!.rows[0];
    component.openFreight(row);
    expect(component.freightForm.controls.PV.value).toBe('');
    component.useBudgetRoute(row);
    expect(component.freightForm.controls.PV.value).toBe('20');
    component.freightForm.patchValue({ destination: 'Canteiro', LN: '12,5' });
    component.saveFreight();

    const patch = http.expectOne(
      (r) => r.url === budgetUrl('atualizar-frete-cotacao-orcamento'),
    );
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.params.get('budget_id')).toBe('5');
    expect(patch.request.params.get('link_id')).toBe('9');
    expect(patch.request.body).toEqual({
      destination: 'Canteiro',
      km: { LN: '12.5', RP: '0', PV: '20', FO: '0' },
    });
    patch.flush({});
    expect(component.freightLinkId).toBeNull();

    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento'))
      .flush({ ...BUDGET, results: [link] });
    http
      .expectOne((r) => r.url === budgetUrl('listar-valores-insumo'))
      .flush({ budget_id: 5, budget_status: 'DRAFT', results: [] });
    tick();
    http
      .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
      .flush({
        compare: BUDGET.compare,
        sicro_error: null,
        adjustment_error: null,
        results: [],
      });
    fixture.detectChanges();

    // 13, passo 1: adota a cotação como valor do material no orçamento.
    const adoptButton = fixture.nativeElement.querySelector('[data-testid="adopt-9"]') as HTMLButtonElement;
    expect(adoptButton).toBeTruthy();
    spyOn(TestBed.inject(ConfirmDialogService), 'confirmThen').and.callFake(
      (_message: string, action: () => void) => action(),
    );
    adoptButton.click();
    const adopt = http.expectOne((r) => r.url === budgetUrl('adotar-cotacao-valor-insumo'));
    expect(adopt.request.body).toEqual({ budget_id: 5, budget_quotation_id: 9 });
    adopt.flush({ code: 'M0028', value: '80.0000', unit: 'm³' });
    http
      .expectOne((r) => r.url === budgetUrl('listar-valores-insumo'))
      .flush({ budget_id: 5, budget_status: 'DRAFT', results: [{ budget_quotation_id: 9, value: '80.0000' }] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="adopt-notice"]').textContent).toContain(
      'M0028 passa a valer',
    );
    expect(fixture.nativeElement.querySelector('[data-testid="adopted-9"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="adopt-9"]')).toBeNull();
  }));

  describe('UC17: fornecedor e local sem sair da cotação', () => {
    function openQuotationForm(query: Record<string, string> = { orcamento: '5' }) {
      const ctx = setup(query);
      const { fixture, component, http } = ctx;
      fixture.detectChanges();
      http.expectOne((r) => r.url === budgetUrl('listar-cotacoes-orcamento')).flush(BUDGET);
      tick();
      http
        .expectOne((r) => r.url === budgetUrl('listar-cotacoes'))
        .flush({ compare: BUDGET.compare, sicro_error: null, adjustment_error: null, results: [] });
      component.openForm();
      http.expectOne(budgetUrl('listar-locais')).flush([]);
      http.expectOne(budgetUrl('listar-fornecedores')).flush([]);
      http.expectOne((r) => r.url === pricebookUrl('listar-indices-reajustamento')).flush({ results: [] });
      fixture.detectChanges();
      return ctx;
    }

    it('cadastra fornecedor e local e deixa o local escolhido', fakeAsync(() => {
      const { fixture, component, http } = openQuotationForm();
      component.selectMaterial({ code: 'M0084', description: 'Areia média', unit: 'm³' });
      http.expectOne((r) => r.url === MASS_URL).flush(massBody([]));
      component.form.patchValue({ unitPrice: '110' });

      const page: HTMLElement = fixture.nativeElement;
      expect(page.textContent).toContain('Nenhum local cadastrado');
      (page.querySelector('[data-testid="quotation-new-location-button"]') as HTMLButtonElement).click();
      fixture.detectChanges();
      tick();
      http.expectOne(budgetUrl('listar-fornecedores')).flush([]);
      http.expectOne(budgetUrl('listar-naturezas')).flush([{ id: 4, code: 'areal', name: 'Areal' }]);
      fixture.detectChanges();

      // Sem fornecedor ativo, o formulário do fornecedor já vem aberto.
      const panel = page.querySelector('[data-testid="quotation-new-location"]') as HTMLElement;
      expect(panel).toBeTruthy();
      const legalName = panel.querySelector('#new-supplier-legal-name') as HTMLInputElement;
      legalName.value = 'Areal Lemos Ltda';
      legalName.dispatchEvent(new Event('input'));
      (panel.querySelector('[data-testid="quotation-new-supplier"] button[type="submit"]') as HTMLButtonElement).click();
      const supplier = http.expectOne(budgetUrl('criar-fornecedor'));
      expect(supplier.request.body.legal_name).toBe('Areal Lemos Ltda');
      supplier.flush({ id: 2, legal_name: 'Areal Lemos Ltda', trade_name: '', active: true });
      fixture.detectChanges();
      expect(panel.textContent).toContain('Fornecedor Areal Lemos Ltda cadastrado');
      expect((panel.querySelector('#location-supplier') as HTMLSelectElement).selectedIndex).toBe(1);
      // O material da cotação já vem marcado no local.
      expect(panel.textContent).toContain('M0084 · Areia média');

      for (const [id, value] of [['#location-name', 'Porto de areia'], ['#location-municipality', 'Goiânia']]) {
        const input = panel.querySelector(id) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      const state = panel.querySelector('#location-state') as HTMLSelectElement;
      state.value = 'GO';
      state.dispatchEvent(new Event('change'));
      (panel.querySelector('app-occurrence-location-form button[type="submit"]') as HTMLButtonElement).click();
      const location = http.expectOne(budgetUrl('criar-local'));
      expect(location.request.body.supplier).toBe(2);
      expect(location.request.body.material_codes).toEqual(['M0084']);
      location.flush({ id: 3, supplier: 2, name: 'Porto de areia', municipality: 'Goiânia', state: 'GO', active: true });

      http
        .expectOne(budgetUrl('listar-locais'))
        .flush([{ id: 3, supplier: 2, name: 'Porto de areia', municipality: 'Goiânia', state: 'GO', active: true }]);
      http.expectOne(budgetUrl('listar-fornecedores')).flush([{ id: 2, legal_name: 'Areal Lemos Ltda', trade_name: '' }]);
      fixture.detectChanges();
      tick();

      expect(page.querySelector('[data-testid="quotation-new-location"]')).toBeNull();
      expect(component.form.controls.locationId.value).toBe(3);
      expect(component.locations[0].label).toBe('Areal Lemos Ltda — Porto de areia (Goiânia/GO)');
      // O que já estava digitado na cotação continua.
      expect(component.material?.code).toBe('M0084');
      expect(component.form.controls.unitPrice.value).toBe('110');
    }));

    it('quem não cadastra local não vê o botão', fakeAsync(() => {
      const { fixture } = setup();
      TestBed.inject(AuthService).user.set({
        id: '3',
        email: 'cot@example.com',
        is_active: true,
        is_superuser: false,
        permissions: ['budget-engine/listar-cotacoes', 'budget-engine/criar-cotacao'],
      } as never);
      fixture.detectChanges();
      const http = TestBed.inject(HttpTestingController);
      http.expectOne((r) => r.url === pricebookUrl('listar-arquivos-base')).flush({ count: 0, results: [] });
      tick();
      http.match(() => true).forEach((request) => request.flush({ results: [] }));
      fixture.componentInstance.openForm();
      http.expectOne(budgetUrl('listar-locais')).flush([]);
      http.expectOne(budgetUrl('listar-fornecedores')).flush([]);
      http.match(() => true).forEach((request) => request.flush({ results: [] }));
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="quotation-new-location-button"]')).toBeNull();
    }));
  });
});
