import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

import { OwnCompositionPageComponent } from './own-composition-page.component';
import { integrationUrl } from '../../../core/api/api-url';
import { AuthService } from '../../../core/auth/auth.service';
import { ApiOwnCompositionStructure, ApiOwnItem } from '../../../core/integrations/budget/budget-api.models';

const url = (operation: string) => integrationUrl('budget-engine', operation);

const BASE: ApiOwnItem = {
  id: 3, kind: 'CO', kind_label: 'Composição', code: 'PC-0001', description: 'Calçada própria', unit: 'm²',
  unit_mass: null, active: true, team_id: 10, owner_user_id: 7, in_use: false, updated_at: '2026-12-18',
};

const STRUCTURE: ApiOwnCompositionStructure = {
  ...BASE,
  production: '10.0000000',
  fic: '0.0100000',
  composition_group: 'CP',
  items: [
    { input_group: 'MO', code: 'P9824', description: 'Servente', unit: 'h', quantity: '2.0000000', input_use: null, own: false },
    { input_group: 'EQ', code: 'PE-0001', description: 'Rolo', unit: 'h', quantity: '1.0000000', input_use: '0.800000', own: true },
  ],
};

const OWN: ApiOwnItem[] = [
  { ...BASE, id: 1, kind: 'EQ', code: 'PE-0001', description: 'Rolo', unit: 'h' },
  { ...BASE, id: 4, kind: 'MA', code: 'PM-0001', description: 'Brita própria', unit: 'm³', unit_mass: '1.500000' },
  { ...BASE, id: 2, kind: 'CO', code: 'PC-0002', description: 'Base de brita', unit: 'm³' },
  BASE,
];

describe('OwnCompositionPageComponent', () => {
  let fixture: ComponentFixture<OwnCompositionPageComponent>;
  let component: OwnCompositionPageComponent;
  let http: HttpTestingController;

  const editor = [
    'budget-engine/consultar-estrutura-composicao-propria',
    'budget-engine/gravar-estrutura-composicao-propria',
  ];
  const query = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement | null;

  function setUp(permissions: string[], structure = STRUCTURE): void {
    TestBed.configureTestingModule({
      imports: [OwnCompositionPageComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: '3' }) } } },
      ],
    });
    TestBed.inject(AuthService).user.set({ id: '7', email: 'u@example.com', is_active: true, permissions });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(OwnCompositionPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const request = http.expectOne((req) => req.url === url('consultar-estrutura-composicao-propria'));
    expect(request.request.params.get('own_item_id')).toBe('3');
    request.flush(structure);
    const own = http.expectOne((req) => req.url === url('listar-itens-proprios'));
    expect(own.request.params.get('team_id')).toBe('10');
    expect(own.request.params.get('active')).toBe('true');
    own.flush({ results: OWN });
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('mostra cabeçalho e itens, com o selo nos próprios', () => {
    setUp(editor);
    expect([component.production, component.fic, component.compositionGroup]).toEqual(['10', '0,01', 'CP']);
    expect(component.rows.map((row) => [row.code, row.quantity, row.input_use])).toEqual([
      ['P9824', '2', ''],
      ['PE-0001', '1', '0,8'],
    ]);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="oc-own-badge"]').length).toBe(1);
    // A própria composição não aparece nas sugestões.
    expect(component.suggestions().map((item) => item.code)).toEqual(['PE-0001', 'PM-0001', 'PC-0002']);
  });

  it('composição própria entra como auxiliar e a gravação manda os itens', () => {
    setUp(editor);
    component.addRow();
    const row = component.rows.at(-1)!;
    component.codeChanged(row, 'pc-0002');
    expect([row.code, row.input_group, row.description, row.unit]).toEqual(['PC-0002', 'AX', 'Base de brita', 'm³']);
    expect(component.invalidReason).toBe('Informe a quantidade de PC-0002.');
    row.quantity = '0,25';
    component.production = '';
    expect(component.invalidReason).toBe('Informe a produção da equipe (maior que zero).');
    component.production = '12,5';
    expect(component.invalidReason).toBe('');

    component.save();
    const request = http.expectOne((req) => req.url === url('gravar-estrutura-composicao-propria'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.params.get('own_item_id')).toBe('3');
    expect(request.request.body.production).toBe('12.5');
    expect(request.request.body.fic).toBe('0.01');
    expect(request.request.body.items).toEqual([
      { input_group: 'MO', code: 'P9824', description: 'Servente', unit: 'h', quantity: '2', input_use: null, proprietary_item: '' },
      { input_group: 'EQ', code: 'PE-0001', description: 'Rolo', unit: 'h', quantity: '1', input_use: '0.8', proprietary_item: '' },
      {
        input_group: 'AX', code: 'PC-0002', description: 'Base de brita', unit: 'm³', quantity: '0.25', input_use: null,
        proprietary_item: '',
      },
    ]);
    request.flush({ ...STRUCTURE, production: '12.5000000' });
    fixture.detectChanges();
    expect(query('[data-testid="own-composition-message"]')?.textContent).toContain('PC-0001');
  });

  it('mostra a recusa do backend (ciclo)', () => {
    setUp(editor);
    component.save();
    http
      .expectOne((req) => req.url === url('gravar-estrutura-composicao-propria'))
      .flush({ items: ['Ciclo de auxiliares: PC-0001 → PC-0002 → PC-0001.'] }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(query('[data-testid="own-composition-error"]')?.textContent).toContain('Ciclo de auxiliares');
  });

  it('código do SICRO escolhe o grupo pelo padrão', () => {
    setUp(editor);
    component.addRow();
    const row = component.rows.at(-1)!;
    for (const [code, group] of [['P9825', 'MO'], ['e9662', 'EQ'], ['M1796', 'MA'], ['0307731', 'AX']]) {
      component.codeChanged(row, code);
      expect(row.input_group).withContext(code).toBe(group as never);
    }
    component.codeChanged(row, 'XYZ');
    expect(row.input_group).toBe('AX');
  });

  it('UC-19 passo 3: transporte leva o item transportado, com a massa sugerida', () => {
    setUp(editor);
    component.addRow();
    const material = component.rows.at(-1)!;
    component.codeChanged(material, 'PM-0001');
    material.quantity = '1,1';
    component.addRow();
    const transport = component.rows.at(-1)!;
    transport.input_group = 'LN';
    component.codeChanged(transport, '5914359');
    // O código de 7 dígitos não troca o transporte por auxiliar.
    expect(transport.input_group).toBe('LN');
    expect(component.invalidReason).toBe('Informe a quantidade de 5914359.');
    transport.quantity = '1';
    expect(component.invalidReason).toBe('Transporte 5914359: informe o item transportado.');
    transport.quantity = '';
    component.transportedChanged(transport, 'pm-0001');
    // 1,1 m³ × 1,5 t/m³.
    expect(transport.quantity).toBe('1,65');
    expect(component.invalidReason).toBe('');
    fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
    fixture.detectChanges();
    expect(query(`[data-testid="oc-transported-${transport.key}"]`)).not.toBeNull();

    component.save();
    const request = http.expectOne((req) => req.url === url('gravar-estrutura-composicao-propria'));
    expect(request.request.body.items.at(-1)).toEqual({
      input_group: 'LN', code: '5914359', description: '', unit: '', quantity: '1.65', input_use: null,
      proprietary_item: 'PM-0001',
    });
    request.flush(STRUCTURE);
  });

  it('equipamento sem utilização não grava', () => {
    setUp(editor);
    component.rows[1].input_use = '1,5';
    expect(component.invalidReason).toBe('Equipamento PE-0001: utilização produtiva de 0 a 1.');
    component.save();
    http.expectNone((req) => req.url === url('gravar-estrutura-composicao-propria'));
  });

  it('só leitura sem permissão de gravar', () => {
    setUp(['budget-engine/consultar-estrutura-composicao-propria']);
    expect(query('[data-testid="oc-save"]')).toBeNull();
    expect(query('[data-testid="oc-code"]')).toBeNull();
    expect(query('[data-testid="own-composition-items"]')?.textContent).toContain('PE-0001');
  });
});
