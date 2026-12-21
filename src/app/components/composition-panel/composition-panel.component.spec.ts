import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { CompositionPanelComponent } from './composition-panel.component';
import { detectOnPush } from '../../core/view/detect-on-push.testing';

describe('CompositionPanelComponent', () => {
  let component: CompositionPanelComponent;
  let fixture: ComponentFixture<CompositionPanelComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CompositionPanelComponent],
      providers: [provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(CompositionPanelComponent);
    component = fixture.componentInstance;
    detectOnPush(fixture);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('mostra o custo unitário no formato brasileiro', () => {
    component.composition = {
      code: '1416201',
      description: 'Corte de barras',
      referenceDate: '2023-07-01'
    } as never;
    component.compositionCatalog = { unit: 'cm²' } as never;
    component.calculation = {
      composition_id: '1416201',
      reference_base_date: '2023-07-01',
      unit_cost: '1234.5',
      costs: {},
      detail: {
        equipment: [],
        labor: [],
        materials: [],
        composition_references: []
      }
    } as never;
    detectOnPush(fixture);

    const header = fixture.nativeElement.querySelector('strong').textContent;
    expect(header.replace(/\s+/g, ' ').trim()).toBe('R$ 1.234,50 / cm²');
  });

  function calculation(referenceBaseDate: string) {
    return {
      composition_id: '0307731',
      reference_base_date: referenceBaseDate,
      unit_cost: '80',
      costs: {},
      detail: {
        equipment: [],
        labor: [],
        materials: [],
        composition_references: [
          { code: '5914655', description: 'Tempo fixo', group: 'TF', quantity: '1', unit_cost: '1', total_cost: '1' },
          { code: '5914655', description: 'Tempo fixo', group: 'TF', quantity: '2', unit_cost: '1', total_cost: '2' }
        ]
      }
    } as never;
  }

  it('UC-19: selo "Próprio" nos itens e auxiliares próprios', () => {
    component.composition = { code: 'PC-0001', description: 'Calçada', referenceDate: '2023-07-01' } as never;
    component.ownCodes = new Set(['PM-0001', 'PC-0002']);
    component.calculation = {
      composition_id: 'PC-0001',
      reference_base_date: '2023-07-01',
      unit_cost: '11.72',
      costs: {},
      detail: {
        equipment: [],
        labor: [],
        materials: [
          { code: 'PM-0001', description: 'Brita reciclada', unit: 'm³', quantity: '1', monetary_value: '48.55', total_cost: '48.55' },
          { code: 'M1796', description: 'Gás acetileno', unit: 'kg', quantity: '1', monetary_value: '2', total_cost: '2' },
        ],
        composition_references: [
          { code: 'PC-0002', description: 'Base de brita', group: 'AX', quantity: '0.1', unit_cost: '55.98', total_cost: '5.598' },
        ],
      },
    } as never;
    detectOnPush(fixture);

    const rows = [...fixture.nativeElement.querySelectorAll('[data-testid="panel-own-badge"]')].map(
      (badge: HTMLElement) => badge.closest('tr')!.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(rows.length).toBe(2);
    expect(rows[0]).toContain('PM-0001');
    expect(rows[1]).toContain('PC-0002');
  });

  it('mostra a data-base dos preços do orçamento, não a da estrutura', () => {
    component.composition = { code: '0307731', description: 'Apoio', referenceDate: '2023-07-01' } as never;
    component.monetaryBaseDate = '2017-01-01';
    component.calculation = calculation('2023-07-01');
    detectOnPush(fixture);

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-testid="monetary-base-date"]')?.textContent?.trim())
      .toBe(component.formatMonthYear('2017-01-01'));
    expect(component.formatMonthYear('2017-01-01')).not.toBe(component.formatMonthYear('2023-07-01'));
  });

  it('mostra o custo do FIT só quando ele entrou no cálculo', () => {
    component.composition = { code: '0307731', description: 'Apoio', referenceDate: '2023-07-01' } as never;
    component.calculation = calculation('2023-07-01');
    detectOnPush(fixture);
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-testid="fit-cost"]')).toBeNull();

    component.calculation = {
      ...(calculation('2023-07-01') as object),
      costs: { fit_percentage: '0.0193', fit_cost: '0.7720' },
    } as never;
    detectOnPush(fixture);
    const fit = element.querySelector('[data-testid="fit-cost"]')?.textContent?.replace(/\s+/g, ' ').trim();
    expect(fit).toBe('Custo do FIT (1,93%): R$ 0,7720');
  });

  it('usa a descrição do pricebook quando a composição só tem o código', () => {
    component.composition = { code: '0307731', description: '0307731', referenceDate: '2023-07-01' } as never;
    component.compositionCatalog = { description: 'Aparelho de apoio de neoprene fretado', unit: 'dm³' } as never;
    detectOnPush(fixture);

    expect(component.title).toBe('0307731 - Aparelho de apoio de neoprene fretado');

    component.compositionCatalog = null;
    expect(component.title).toBe('0307731');
  });

  it('mostra os transportes depois dos tempos fixos', () => {
    component.composition = { code: '4915757', description: 'Tapa buraco', referenceDate: '2023-07-01' } as never;
    component.calculation = {
      composition_id: '4915757',
      reference_base_date: '2023-07-01',
      unit_cost: '255.10',
      costs: {},
      detail: { equipment: [], labor: [], materials: [], composition_references: [] },
    } as never;
    component.budgetId = '1';
    component.unitCostWithTransport = 300.1;
    component.transport = {
      mode: 'EMBEDDED',
      service: { id: 7, code: '001', description: 'Tapa buraco' },
      composition_id: '4915757',
      reference_base_date: '2023-07-01',
      lines: [
        {
          item_code: '4900001', item_description: 'CBUQ faixa C', item_unit: 't', via: 'PV',
          factor: '2.4', km: '30', transport_code: '5914374', transport_description: 'Transporte PV',
          transport_unit: 'tkm', transport_unit_cost: '0.625', cost: '45.0000', has_route: true,
        },
        {
          item_code: 'M3507', item_description: 'Material retirado', item_unit: 'm³', via: 'LN',
          factor: '1.5', km: '0', transport_code: '5914359', transport_description: 'Transporte LN',
          transport_unit: 'tkm', transport_unit_cost: null, cost: null, has_route: false,
        },
      ],
      transport_unit_cost: '45.0000',
      issues: [],
    };
    detectOnPush(fixture);

    const element: HTMLElement = fixture.nativeElement;
    const titles = [...element.querySelectorAll('.input-section h3')].map((h3) => h3.textContent?.trim());
    expect(titles.slice(-2)).toEqual(['Tempos fixos', 'Transportes']);
    const section = element.querySelector('[data-testid="composition-transport"]') as HTMLElement;
    const text = section.textContent!.replace(/\s+/g, ' ');
    expect(text).toContain('R$ 45,0000');
    expect(text).toContain('4900001');
    expect(text).toContain('2,40000');
    expect(text).toContain('sem rota');
    expect(text).toContain('R$ 300,1000 com transporte');
    expect(section.querySelector('a')?.getAttribute('href')).toBe('/orcamentos/1/transportes');
  });

  it('sem transporte, não mostra a seção', () => {
    component.calculation = {
      composition_id: 'x', reference_base_date: '2023-07-01', unit_cost: '1', costs: {},
      detail: { equipment: [], labor: [], materials: [], composition_references: [] },
    } as never;
    detectOnPush(fixture);
    expect(fixture.nativeElement.querySelector('[data-testid="composition-transport"]')).toBeNull();
  });
});
