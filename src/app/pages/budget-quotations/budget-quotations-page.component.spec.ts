import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { BudgetQuotationsPageComponent, QUOTATION_TABS } from './budget-quotations-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { ApiAbcInputItem, ApiInputSubstitution } from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const CEMENT: ApiInputSubstitution = {
  id: 1,
  budget_id: 10,
  group: 'MA',
  sicro_code: 'M0028',
  sicro_description: 'Cimento',
  sicro_unit: 'kg',
  code: 'CT-MA-001',
  description: 'Cimento CP-II local',
  value: '0.6500',
  productive_value: null,
  unproductive_value: null,
  supplier: 'Loja A',
  quoted_at: '2026-12-01',
  source_document: 'Proposta 12',
  justification: '',
  updated_by_user_id: 7,
  created_at: '2026-12-18T10:00:00Z',
  updated_at: '2026-12-18T10:00:00Z',
};

function used(code: string, description: string, extra: Partial<ApiAbcInputItem> = {}): ApiAbcInputItem {
  return {
    order: 1,
    code,
    description,
    unit: 'h',
    quantity: '1',
    unit_price: null,
    productive_quantity: '1',
    unproductive_quantity: '0',
    productive_price: '174.0600',
    unproductive_price: '60.0000',
    total_cost: '87.03',
    participation: '100',
    accumulated_participation: '100',
    classification: 'A',
    composition_codes: ['0307731'],
    ...extra,
  };
}

describe('BudgetQuotationsPageComponent', () => {
  let fixture: ComponentFixture<BudgetQuotationsPageComponent>;
  let component: BudgetQuotationsPageComponent;
  let http: HttpTestingController;

  const editor = [
    'budget-engine/listar-substituicoes-insumo',
    'budget-engine/criar-substituicao-insumo',
    'budget-engine/curva-abc-insumos',
  ];

  function render(): void {
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
  }

  function setUp(permissions: string[], results = [CEMENT], status = 'DRAFT', tab: string | null = null): void {
    TestBed.configureTestingModule({
      imports: [BudgetQuotationsPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({ budgetId: '10' }),
              queryParamMap: convertToParamMap(tab ? { aba: tab } : {}),
            },
          },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: '7', email: 'u@example.com', is_active: true, permissions });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetQuotationsPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const request = http.expectOne((req) => req.url === url('listar-substituicoes-insumo'));
    expect(request.request.params.get('budget_id')).toBe('10');
    request.flush({ budget_id: 10, budget_status: status, results });
    render();
  }

  function flushUsed(): void {
    http.expectOne((req) => req.url === url('curva-abc-insumos')).flush({
      budget_id: 10,
      monetary_base_date: '2017-01-01',
      curve: {
        groups: [
          { group: 'EQ', items: [used('E9592', 'Caminhão')] },
          {
            group: 'MA',
            items: [
              used('M0028', 'Cimento', { unit: 'kg', unit_price: '0.6500', productive_price: null, unproductive_price: null }),
              used('M0786', 'EPS', { unit: 'm³', unit_price: '300.0000', productive_price: null, unproductive_price: null }),
            ],
          },
        ],
      },
      issues: [],
    });
    render();
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const query = (testId: string) => element().querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;

  afterEach(() => http?.verify());

  it('tem as quatro abas e abre na indicada pela URL', () => {
    setUp(editor, [CEMENT], 'DRAFT', 'materiais');
    flushUsed();
    expect(QUOTATION_TABS.map((tab) => tab.label)).toEqual([
      'Equipamentos',
      'Materiais',
      'Mão de obra',
      'Atividades auxiliares',
    ]);
    expect(component.tab().group).toBe('MA');
    expect(query('substitution-M0028')?.textContent).toContain('CT-MA-001');
    expect(query('new-substitution')?.getAttribute('title')).toBe('Novo material');
    expect(query('supplier-quotations')).not.toBeNull();
    // Insumos do orçamento: o substituído mostra o novo; o outro, "Substituir".
    expect(query('used-M0028')?.textContent).toContain('CT-MA-001 no lugar de M0028');
    expect(query('replace-M0786')).not.toBeNull();
  });

  it('substitui equipamento do orçamento com as horas produtiva e improdutiva', () => {
    setUp(editor, []);
    flushUsed();
    expect(component.tab().group).toBe('EQ');
    query('replace-E9592')!.click();
    render();
    expect(component.form.sicroCode).toBe('E9592');
    component.form.description = 'Caminhão locado';
    component.form.productiveValue = '1.200,5';
    expect(component.canSubmit).toBeFalse();
    component.form.unproductiveValue = '80';
    component.submit();
    const request = http.expectOne(url('criar-substituicao-insumo'));
    expect(request.request.body).toEqual({
      budget_id: 10,
      code: '',
      description: 'Caminhão locado',
      value: null,
      productive_value: '1200.5',
      unproductive_value: '80',
      supplier: '',
      quoted_at: null,
      source_document: '',
      justification: '',
      group: 'EQ',
      sicro_code: 'E9592',
      sicro_description: 'Caminhão',
      sicro_unit: 'h',
    });
    request.flush({
      ...CEMENT,
      id: 2,
      group: 'EQ',
      sicro_code: 'E9592',
      code: 'CT-EQ-001',
      value: null,
      productive_value: '1200.5000',
      unproductive_value: '80.0000',
    });
    render();
    expect(component.formOpen).toBeFalse();
    expect(query('quotations-message')?.textContent).toContain('CT-EQ-001 substitui E9592');
    expect(query('substitution-E9592')?.textContent?.replace(/\s/g, ' ')).toContain('1.200,5000 / R$ 80,0000');
  });

  it('atividade auxiliar tem preço fechado e não lista insumos', () => {
    setUp(editor, [], 'DRAFT', 'atividades-auxiliares');
    flushUsed();
    component.openNew();
    render();
    expect(element().textContent).toContain('Preço unitário fechado');
    expect(query('used-inputs')).toBeNull();
    component.form.sicroCode = '0307731';
    component.form.description = 'Apoio fornecido';
    component.form.value = '150';
    component.submit();
    const request = http.expectOne(url('criar-substituicao-insumo'));
    expect(request.request.body.group).toBe('AX');
    expect(request.request.body.value).toBe('150');
    request.flush({ ...CEMENT, id: 3, group: 'AX', sicro_code: '0307731', code: 'CT-AX-001' });
  });

  it('altera e volta ao SICRO', () => {
    setUp(editor, [CEMENT], 'DRAFT', 'materiais');
    flushUsed();
    component.openEdit(CEMENT);
    component.form.value = '0,7';
    component.submit();
    const patch = http.expectOne((req) => req.url === url('atualizar-substituicao-insumo'));
    expect(patch.request.params.get('substitution_id')).toBe('1');
    expect(patch.request.body.value).toBe('0.7');
    expect(patch.request.body.group).toBeUndefined();
    patch.flush({ ...CEMENT, value: '0.7000' });
    expect(component.items()[0].value).toBe('0.7000');

    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.remove(component.items()[0]);
    http.expectOne((req) => req.url === url('excluir-substituicao-insumo')).flush(null);
    expect(component.items()).toEqual([]);
  });

  it('material asfáltico mostra o preço calculado e leva à tela de asfálticos', () => {
    setUp(editor, [{ ...CEMENT, sicro_code: 'M0104', code: 'CT-MA-001', source: 'ASPHALT', value: null }], 'DRAFT', 'materiais');
    flushUsed();
    const row = query('substitution-M0104')!;
    expect(row.textContent).toContain('Calculado (materiais asfálticos)');
    expect(row.textContent).toContain('Ver cálculo');
    expect(row.querySelector('[title="Alterar"]')).toBeNull();
  });

  it('revisor e orçamento finalizado só leem', () => {
    setUp(['budget-engine/listar-substituicoes-insumo'], [CEMENT], 'DRAFT', 'materiais');
    expect(query('new-substitution')).toBeNull();
    expect(query('used-inputs')).toBeNull();
    expect(element().textContent).not.toContain('Voltar ao SICRO');
    expect(element().querySelector('[title="Voltar ao SICRO"]')).toBeNull();
  });

  it('orçamento finalizado não edita', () => {
    setUp(editor, [CEMENT], 'FINALIZED');
    flushUsed();
    expect(component.canEdit).toBeFalse();
    expect(query('finalized-notice')).not.toBeNull();
    expect(query('replace-E9592')).toBeNull();
  });
});
