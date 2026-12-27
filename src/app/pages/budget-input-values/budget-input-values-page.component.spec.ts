import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { BudgetInputValuesPageComponent } from './budget-input-values-page.component';
import { normalizeDecimal } from '../../core/format/format';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import { ApiBudgetInputValue } from '../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const SAND: ApiBudgetInputValue = {
  id: 1,
  budget_id: 10,
  code: 'M0028',
  group: 'MA',
  classification: '',
  description: 'Areia média',
  unit: 'm³',
  value: '80.0000',
  sicro_value: '60.0000',
  difference_percent: '33.33',
  source: 'QUOTATION',
  budget_quotation_id: 5,
  justification: 'Cotação Areal Lemos',
  updated_by_user_id: 7,
  created_at: '2026-12-18T10:00:00Z',
  updated_at: '2026-12-18T10:00:00Z',
};

describe('BudgetInputValuesPageComponent', () => {
  let fixture: ComponentFixture<BudgetInputValuesPageComponent>;
  let component: BudgetInputValuesPageComponent;
  let http: HttpTestingController;

  function setUp(permissions: string[], results = [SAND], status = 'DRAFT'): void {
    TestBed.configureTestingModule({
      imports: [BudgetInputValuesPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ budgetId: '10' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: '7', email: 'u@example.com', is_active: true, permissions });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetInputValuesPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const request = http.expectOne((req) => req.url === url('listar-valores-insumo'));
    expect(request.request.params.get('budget_id')).toBe('10');
    request.flush({ budget_id: 10, budget_status: status, results });
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const editor = ['budget-engine/listar-valores-insumo', 'budget-engine/criar-valor-insumo'];

  afterEach(() => http?.verify());

  it('lista os valores com o SICRO, a diferença e a origem', () => {
    setUp(editor);
    const row = fixture.nativeElement.querySelector('[data-testid="input-value-M0028"]') as HTMLElement;
    expect(row.textContent).toContain('Areia média');
    expect(row.textContent).toContain('60,00');
    expect(row.textContent).toContain('80,00');
    expect(row.textContent).toContain('33,33%');
    expect(row.textContent).toContain('Cotação');
    expect(text()).toContain('1 de cotação');
  });

  it('sem valores, diz que o orçamento usa o SICRO', () => {
    setUp(editor, []);
    expect(fixture.nativeElement.querySelector('[data-testid="input-values-empty"]')).not.toBeNull();
  });

  it('informa valor de equipamento com a hora produtiva', () => {
    setUp(editor, []);
    component.changeGroup('EQ');
    expect(component.classification).toBe('PR');
    component.code = 'e9001';
    component.value = '1.234,5';
    component.description = 'Caminhão';
    component.unit = 'h';
    component.add();
    const request = http.expectOne(url('criar-valor-insumo'));
    expect(request.request.body).toEqual({
      budget_id: 10,
      code: 'e9001',
      group: 'EQ',
      classification: 'PR',
      value: '1234.5',
      description: 'Caminhão',
      unit: 'h',
      justification: '',
    });
    request.flush({ ...SAND, id: 2, code: 'E9001', group: 'EQ', classification: 'PR', value: '1234.5000' });
    fixture.detectChanges();
    expect(component.items().map((item) => item.code)).toEqual(['E9001']);
    expect(text()).toContain('E9001 passa a valer');
  });

  it('material fora do SICRO pode levar descrição e unidade', () => {
    setUp(editor, []);
    const form = fixture.nativeElement as HTMLElement;
    expect(form.querySelector('[data-testid="iv-description"]')).not.toBeNull();
    expect(form.querySelector('[data-testid="iv-unit"]')).not.toBeNull();
    component.code = 'M0071';
    component.value = '38431,51';
    component.description = 'Contêiner para guarita';
    component.unit = 'un';
    component.add();
    const request = http.expectOne(url('criar-valor-insumo'));
    expect(request.request.body).toEqual(
      jasmine.objectContaining({ code: 'M0071', group: 'MA', description: 'Contêiner para guarita', unit: 'un' }),
    );
    request.flush({ ...SAND, id: 3, code: 'M0071', value: '38431.5100' });
  });

  it('altera e volta ao SICRO', () => {
    setUp(editor);
    component.edit(SAND);
    component.editValue = '90';
    component.save(SAND);
    const patch = http.expectOne((req) => req.url === url('atualizar-valor-insumo'));
    expect(patch.request.params.get('input_value_id')).toBe('1');
    expect(patch.request.body).toEqual({ value: '90', justification: 'Cotação Areal Lemos' });
    patch.flush({ ...SAND, value: '90.0000', source: 'MANUAL', budget_quotation_id: null });
    expect(component.items()[0].source).toBe('MANUAL');

    spyOn(TestBed.inject(ConfirmDialogService), 'confirm').and.returnValue(of(true));
    component.remove(component.items()[0]);
    http.expectOne((req) => req.url === url('excluir-valor-insumo')).flush(null);
    expect(component.items()).toEqual([]);
  });

  it('revisor e orçamento finalizado só leem', () => {
    setUp(['budget-engine/listar-valores-insumo']);
    expect(fixture.nativeElement.querySelector('[data-testid="iv-add"]')).toBeNull();
    expect(text()).not.toContain('Voltar ao SICRO');
    expect(fixture.nativeElement.querySelector('[title="Voltar ao SICRO"]')).toBeNull();
  });

  it('orçamento finalizado não edita', () => {
    setUp(editor, [SAND], 'FINALIZED');
    expect(component.canEdit).toBeFalse();
    expect(text()).toContain('Orçamento finalizado');
  });

  it('normaliza a vírgula decimal', () => {
    expect(normalizeDecimal('95,5')).toBe('95.5');
    expect(normalizeDecimal('1.234,56')).toBe('1234.56');
    expect(normalizeDecimal('95.5')).toBe('95.5');
  });
});
