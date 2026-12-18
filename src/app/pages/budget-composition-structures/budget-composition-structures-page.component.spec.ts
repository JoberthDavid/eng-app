import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';

import {
  BudgetCompositionStructuresPageComponent,
  compositionOptions,
  editableDecimal,
  groupAfterCode,
} from './budget-composition-structures-page.component';
import { integrationUrl } from '../../core/api/api-url';
import { AuthService } from '../../core/auth/auth.service';
import { ConfirmDialogService } from '../../core/dialog/confirm-dialog.service';
import {
  ApiCompositionStructure,
  ApiCompositionStructureSummary,
} from '../../core/integrations/budget/budget-api.models';
import { ProjectService } from '../../services/project.service';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const SUMMARY: ApiCompositionStructureSummary = {
  id: 3,
  budget_id: 10,
  code: '0307731',
  reference_base_date: '2023-07-01',
  description: 'Escavação',
  unit: 'm³',
  production: '100.0000000',
  fic: '0.0000000',
  sicro_production: '100.0000000',
  sicro_fic: '0.0000000',
  changed: false,
  changed_items: 0,
  justification: '',
  updated_by_user_id: 7,
  created_at: '2026-12-18T10:00:00Z',
  updated_at: '2026-12-18T10:00:00Z',
} as ApiCompositionStructureSummary;

const DETAIL: ApiCompositionStructure = {
  ...SUMMARY,
  budget_status: 'DRAFT',
  used_by_services: ['S1'],
  items: [
    {
      id: 1, input_group: 'EQ', code: 'E9592', description: 'Escavadeira', unit: 'h',
      quantity: '1.0000000', input_use: '0.800000', sicro_quantity: '1.0000000', sicro_input_use: '0.800000',
      status: 'UNCHANGED',
    },
    {
      id: 2, input_group: 'MA', code: 'M0798', description: 'Material', unit: 'kg',
      quantity: '2.0000000', input_use: null, sicro_quantity: '2.0000000', sicro_input_use: null,
      status: 'UNCHANGED',
    },
    {
      id: 3, input_group: 'PV', code: '5914389', description: 'Transporte', unit: 'tkm',
      quantity: '0.0020000', input_use: null, proprietary_item: 'M0798', sicro_quantity: '0.0020000',
      sicro_input_use: null, status: 'UNCHANGED',
    },
  ],
  removed: [{ input_group: 'MO', code: 'P9821', description: 'Servente', unit: 'h', sicro_quantity: '3.0000000' }],
};

const BUDGET = {
  services: [
    {
      code: 'S1',
      compositions: [
        {
          code: '0307731', description: 'Escavação', referenceBaseDate: '2023-07-01',
          auxiliaryCompositions: [{ code: '5914655', description: 'Auxiliar' }],
          fixedTimeCompositions: [],
        },
        { code: '1416201', description: 'Concreto', referenceBaseDate: '2023-07-01' },
      ],
    },
  ],
};

describe('BudgetCompositionStructuresPageComponent', () => {
  let fixture: ComponentFixture<BudgetCompositionStructuresPageComponent>;
  let component: BudgetCompositionStructuresPageComponent;
  let http: HttpTestingController;

  afterEach(() => http?.verify());

  function setUp(permissions: string[], results = [SUMMARY], status = 'DRAFT', budget: object = BUDGET): void {
    TestBed.configureTestingModule({
      imports: [BudgetCompositionStructuresPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ProjectService, useValue: { loadBudget: () => of(budget) } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ budgetId: '10' }), queryParamMap: convertToParamMap({}) },
          },
        },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: '7', email: 'u@example.com', is_active: true, permissions });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BudgetCompositionStructuresPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const request = http.expectOne((req) => req.url === url('listar-estruturas-composicao'));
    expect(request.request.params.get('budget_id')).toBe('10');
    request.flush({ budget_id: 10, budget_status: status, results });
    fixture.detectChanges();
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const query = (testId: string) => element().querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  function openDetail(detail = DETAIL): void {
    query('open-0307731')!.click();
    http.expectOne((req) => req.url === url('consultar-estrutura-composicao')).flush(detail);
    fixture.detectChanges();
  }

  it('UC-19: sugere os itens próprios do projeto e preenche grupo, descrição e unidade', () => {
    setUp(
      ['budget-engine/gravar-estrutura-composicao', 'budget-engine/listar-itens-proprios'],
      [SUMMARY], 'DRAFT', { ...BUDGET, projectId: '5' },
    );
    const own = http.expectOne((req) => req.url === url('listar-itens-proprios'));
    expect(own.request.params.get('project_id')).toBe('5');
    expect(own.request.params.get('active')).toBe('true');
    own.flush({ results: [{
      id: 1, kind: 'EQ', kind_label: 'Equipamento', code: 'PE-0001', description: 'Rolo próprio', unit: 'h',
      unit_mass: null, active: true, team_id: null, owner_user_id: 7, in_use: false, updated_at: '',
    }] });
    openDetail();
    component.addItem();
    const added = component.items[component.items.length - 1];
    component.codeChanged(added, 'pe-0001');
    expect([added.code, added.input_group, added.description, added.unit]).toEqual(['PE-0001', 'EQ', 'Rolo próprio', 'h']);
    expect(component.isOwn(added.code)).toBeTrue();
    expect(query('own-items-hint')).withContext('hint').not.toBeNull();
    component.codeChanged(added, 'M9999');
    expect(added.description).toBe('Rolo próprio');
  });

  it('lista as estruturas e oferece só as composições ainda não copiadas', () => {
    setUp(['budget-engine/gravar-estrutura-composicao']);

    expect(query('structure-0307731')?.textContent).toContain('Igual ao SICRO');
    expect(component.availableOptions().map((option) => option.code)).toEqual(['1416201', '5914655']);
  });

  it('copia a composição escolhida e abre o editor', () => {
    setUp(['budget-engine/gravar-estrutura-composicao'], []);
    expect(query('structures-empty')).not.toBeNull();

    component.selectedOption = '1416201|2023-07-01';
    component.copy();
    const request = http.expectOne((req) => req.url === url('copiar-estrutura-composicao'));
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(
      jasmine.objectContaining({ code: '1416201', reference_base_date: '2023-07-01' }),
    );
    request.flush({ ...DETAIL, code: '1416201' });
    http.expectOne((req) => req.url === url('listar-estruturas-composicao'))
      .flush({ budget_id: 10, budget_status: 'DRAFT', results: [{ ...SUMMARY, code: '1416201' }] });
    fixture.detectChanges();

    expect(query('structure-editor')?.textContent).toContain('1416201');
    expect(query('structures-message')?.textContent).toContain('copiada do SICRO');
  });

  it('copia por código e data-base informados', () => {
    setUp(['budget-engine/gravar-estrutura-composicao'], []);
    component.otherCode = ' 5914655 ';
    component.otherBaseDate = '2023-07-01';
    component.copy();
    const request = http.expectOne((req) => req.url === url('copiar-estrutura-composicao'));
    expect(request.request.body).toEqual(
      jasmine.objectContaining({ code: '5914655', reference_base_date: '2023-07-01' }),
    );
    request.flush({ error: 'not found' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(query('structures-error')).not.toBeNull();
  });

  it('edita quantidade, restaura removido, inclui item e grava tudo', () => {
    setUp(['budget-engine/gravar-estrutura-composicao']);
    openDetail();

    expect(query('structure-removed')?.textContent).toContain('P9821');
    const material = component.items.find((item) => item.code === 'M0798')!;
    material.quantity = '2,5';
    expect(component.status(material)).toBe('CHANGED');

    component.restore(component.removed[0]);
    component.addItem();
    const added = component.items[component.items.length - 1];
    expect(component.invalidReason).toContain('código');
    added.code = 'M1335';
    added.description = 'Cimento';
    added.unit = 'kg';
    added.quantity = '1';
    expect(component.status(added)).toBe('ADDED');
    component.production = '80';
    expect(component.invalidReason).toBe('');

    component.save();
    const request = http.expectOne((req) => req.url === url('gravar-estrutura-composicao'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.params.get('structure_id')).toBe('3');
    expect(request.request.body.production).toBe('80');
    expect(request.request.body.items.map((item: { code: string }) => item.code))
      .toEqual(['E9592', 'M0798', '5914389', 'P9821', 'M1335']);
    // UC-19 passo 3: o item transportado continua no transporte.
    expect(request.request.body.items[2].proprietary_item).toBe('M0798');
    expect(request.request.body.items[1].proprietary_item).toBe('');
    expect(request.request.body.items[1].quantity).toBe('2.5');
    expect(request.request.body.items[0].input_use).toBe('0.8');
    expect(request.request.body.items[1].input_use).toBeNull();
    request.flush({ ...DETAIL, changed: true });
    http.expectOne((req) => req.url === url('listar-estruturas-composicao'))
      .flush({ budget_id: 10, budget_status: 'DRAFT', results: [{ ...SUMMARY, changed: true, changed_items: 3 }] });
    fixture.detectChanges();

    expect(query('structures-message')?.textContent).toContain('gravada');
    expect(query('structure-0307731')?.textContent).toContain('Alterada');
  });

  it('exige produção maior que zero e utilização de equipamento entre 0 e 1', () => {
    setUp(['budget-engine/gravar-estrutura-composicao']);
    openDetail();

    component.production = '0';
    expect(component.invalidReason).toContain('produção');
    component.production = '100';
    component.items[0].input_use = '1,5';
    expect(component.invalidReason).toContain('E9592');
    component.items[0].input_use = '0,5';
    component.items[2].proprietary_item = ' ';
    expect(component.invalidReason).toBe('Transporte 5914389: informe o item transportado.');
    component.removeItem(component.items[2]);
    component.removeItem(component.items[1]);
    expect(component.invalidReason).toBe('');
    expect(component.items.map((item) => item.code)).toEqual(['E9592']);
  });

  it('código de composição em transporte ou tempo fixo mantém o grupo', () => {
    expect(groupAfterCode('LN', '5914359')).toBe('LN');
    expect(groupAfterCode('TF', '5914655')).toBe('TF');
    expect(groupAfterCode('MA', '5914655')).toBe('AX');
    expect(groupAfterCode('LN', 'M0798')).toBe('MA');
    expect(groupAfterCode('PV', 'XYZ')).toBe('PV');
  });

  it('volta ao SICRO depois de confirmar', () => {
    setUp(['budget-engine/gravar-estrutura-composicao']);
    const dialog = TestBed.inject(ConfirmDialogService);
    spyOn(dialog, 'confirm').and.returnValue(of(true));
    openDetail();

    query('back-0307731')!.click();
    const request = http.expectOne((req) => req.url === url('excluir-estrutura-composicao'));
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    fixture.detectChanges();

    expect(component.current).toBeNull();
    expect(query('structures-empty')).not.toBeNull();
    expect(query('structures-message')?.textContent).toContain('voltou à estrutura do SICRO');
  });

  it('só leitura sem permissão de gravar', async () => {
    setUp(['budget-engine/listar-estruturas-composicao']);
    expect(query('structure-copy')).toBeNull();
    expect(query('back-0307731')).toBeNull();
    openDetail();
    expect(query('quantity-M0798')).toBeNull();
    expect(component.formatQuantity(component.plain('0,00627'))).toBe('0,00627');
    expect(query('structure-save')).toBeNull();
    await fixture.whenStable();
    expect((query('structure-production') as HTMLInputElement).disabled).toBeTrue();
  });

  it('só leitura com o orçamento finalizado', () => {
    setUp(['budget-engine/gravar-estrutura-composicao'], [SUMMARY], 'FINALIZED');
    expect(component.canEdit).toBeFalse();
    expect(query('structure-copy')).toBeNull();
  });

  it('mostra decimais da API sem zeros à direita e com vírgula', () => {
    expect(editableDecimal('2.0000000')).toBe('2');
    expect(editableDecimal('0.0062700')).toBe('0,00627');
    expect(editableDecimal('0E-7')).toBe('0');
    expect(editableDecimal('100')).toBe('100');
    expect(editableDecimal(null)).toBe('');
  });

  it('monta as opções sem repetir código e data-base', () => {
    const options = compositionOptions([
      { compositions: [{ code: 'A', description: 'a', referenceBaseDate: '2023-07-01' }] },
      { compositions: [{ code: 'A', description: 'a', referenceBaseDate: '2023-07-01' }] },
      { compositions: [{ code: 'A', description: 'a', referenceBaseDate: '2024-01-01' }] },
    ]);
    expect(options.map((option) => option.value)).toEqual(['A|2023-07-01', 'A|2024-01-01']);
    expect(options[0].label).toBe('A — a (07/2023)');
    expect(compositionOptions([{ compositions: [{ code: 'B', description: 'B', referenceBaseDate: '2023-07-01' }] }])[0].label)
      .toBe('B (07/2023)');
  });
});
